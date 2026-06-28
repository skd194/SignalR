import { IEventAggregator, resolve } from 'aurelia';
import * as signalR from '@microsoft/signalr';

/**
 * The single reusable SignalR client for the whole app.
 *
 * It owns TWO independent HubConnections (chat + notifications) to demonstrate that one
 * browser tab can hold several concurrent SignalR connections, each negotiating its own
 * transport and lifecycle. State exposed here is plain reactive properties so Aurelia's
 * binding system re-renders the UI automatically, plus EventAggregator channels for
 * components that prefer push notifications over polling bound state.
 *
 * Registered as a DI singleton in main.js, so every page shares the same live connection.
 */
export class SignalRService {
  // EventAggregator lets pages subscribe to discrete events (a new message arrived, the
  // connection dropped, a stream produced a value) without each page re-registering hub handlers.
  ea = resolve(IEventAggregator);

  // ----- Reactive state bound directly in templates -----
  connectionState = 'disconnected'; // disconnected | connecting | connected | reconnecting
  connectionId = null;
  transport = 'none'; // reported by the server (authoritative) after the handshake
  connectedSince = null;
  reconnectState = 'inactive'; // inactive | reconnecting | reconnected | failed
  connectionInfo = null; // ConnectionSnapshot from the hub's OnConnectedAsync

  messages = []; // chat + broadcast + private + system messages
  onlineUsers = [];
  roomMembers = [];
  joinedRooms = [];
  typingUsers = []; // usernames currently typing in the active room
  notifications = [];
  progress = null; // { title, percent, message } for the latest progress update
  serverTime = null; // pushed every 10s by the background hosted service
  errors = [];

  banner = ''; // transient status text shown by app.html
  bannerType = 'info'; // info | success | error

  #chat = null;
  #notify = null;
  #starting = null;

  get isConnected() {
    return this.connectionState === 'connected';
  }

  /** Tailwind pill modifier class matching the current connection state. */
  get stateClass() {
    if (this.connectionState === 'connected') return 'pill-ok';
    if (this.connectionState === 'disconnected') return 'pill-err';
    return 'pill-warn';
  }

  /**
   * Builds and starts both hub connections. Idempotent: repeated calls (e.g. several pages
   * calling start() in their attached() hook) reuse the in-flight or established connection.
   */
  async start(token) {
    if (this.#chat) {
      return this.#starting ?? Promise.resolve();
    }

    this.connectionState = 'connecting';
    this.#chat = this.#buildConnection('/hubs/chat', token);
    this.#notify = this.#buildConnection('/hubs/notifications', token);

    this.#registerChatHandlers(this.#chat);
    this.#registerNotificationHandlers(this.#notify);
    this.#registerLifecycle(this.#chat);

    this.#starting = (async () => {
      try {
        // start() runs the full pipeline: POST /negotiate, transport selection, the SignalR
        // handshake, then OnConnectedAsync fires on the server.
        await Promise.all([this.#chat.start(), this.#notify.start()]);
        this.connectionState = 'connected';
        this.connectionId = this.#chat.connectionId;
        this.connectedSince = new Date();
        this.reconnectState = 'inactive';
        this.#setBanner('Connected to SignalR hubs.', 'success');
        this.ea.publish('signalr:connected', { connectionId: this.connectionId });
      } catch (error) {
        this.connectionState = 'disconnected';
        this.#chat = null;
        this.#notify = null;
        this.#setBanner(`Could not connect: ${error.message}`, 'error');
        throw error;
      } finally {
        this.#starting = null;
      }
    })();

    return this.#starting;
  }

  async stop() {
    const connections = [this.#chat, this.#notify].filter(Boolean);
    this.#chat = null;
    this.#notify = null;
    await Promise.all(connections.map((c) => c.stop().catch(() => {})));
    this.connectionState = 'disconnected';
    this.connectionId = null;
    this.transport = 'none';
    this.connectedSince = null;
    this.connectionInfo = null;
    this.joinedRooms = [];
    this.onlineUsers = [];
  }

  #buildConnection(url, token) {
    return (
      new signalR.HubConnectionBuilder()
        // accessTokenFactory supplies the JWT. For WebSockets/SSE the browser can't set an
        // Authorization header, so SignalR appends it as ?access_token=..., which the backend
        // JwtBearer OnMessageReceived handler reads for /hubs requests.
        .withUrl(url, {
          accessTokenFactory: () => token,
          transport:
            signalR.HttpTransportType.WebSockets |
            signalR.HttpTransportType.ServerSentEvents |
            signalR.HttpTransportType.LongPolling,
        })
        // withAutomaticReconnect retries with a back-off (0, 2s, 10s, 30s by default) when the
        // transport drops. The connectionId changes after a successful reconnect.
        .withAutomaticReconnect()
        .configureLogging(signalR.LogLevel.Information)
        .build()
    );
  }

  // ---------------------------------------------------------------------------
  // Chat hub: server-to-client callbacks (names must match IChatClient methods)
  // ---------------------------------------------------------------------------
  #registerChatHandlers(c) {
    c.on('ReceiveMessage', (user, message, sentAt, roomName) =>
      this.#pushMessage({ user, message, sentAt, roomName, type: roomName ? 'room' : 'all' }),
    );
    c.on('ReceiveBroadcast', (user, message, sentAt) =>
      this.#pushMessage({ user, message, sentAt, type: 'broadcast' }),
    );
    c.on('ReceivePrivateMessage', (user, message, sentAt) =>
      this.#pushMessage({ user, message, sentAt, type: 'private' }),
    );
    c.on('ReceiveTypingIndicator', (user, isTyping) => this.#setTyping(user, isTyping));
    c.on('ReceiveReadReceipt', (user, messageId) =>
      this.ea.publish('signalr:read-receipt', { user, messageId }),
    );
    c.on('ReceiveOnlineUsers', (users) => (this.onlineUsers = users));
    c.on('ReceiveRoomJoined', (roomName, users) => {
      if (!this.joinedRooms.includes(roomName)) this.joinedRooms = [...this.joinedRooms, roomName];
      this.roomMembers = users;
      this.#pushMessage({ user: 'System', message: `Joined ${roomName}`, type: 'system' });
    });
    c.on('ReceiveRoomLeft', (roomName) => {
      this.joinedRooms = this.joinedRooms.filter((r) => r !== roomName);
      this.#pushMessage({ user: 'System', message: `Left ${roomName}`, type: 'system' });
    });
    c.on('ReceiveConnectionInfo', (info) => {
      this.connectionInfo = info;
      this.transport = info.transport;
      this.connectionId = info.connectionId;
    });
    c.on('ReceiveServerTime', (serverTime, connectedUsers) => {
      this.serverTime = serverTime;
      this.ea.publish('signalr:server-time', { serverTime, connectedUsers });
    });
    c.on('ReceiveProgress', (title, percentComplete, message) => {
      this.progress = { title, percent: percentComplete, message };
      this.ea.publish('signalr:progress', this.progress);
    });
    c.on('ReceiveError', (message) => this.#pushError(message));
    c.on('UserConnected', (userName) =>
      this.#pushMessage({ user: 'System', message: `${userName} connected`, type: 'system' }),
    );
    c.on('UserDisconnected', (userName, _id, reason) =>
      this.#pushMessage({
        user: 'System',
        message: `${userName} disconnected${reason ? ` (${reason})` : ''}`,
        type: 'system',
      }),
    );
  }

  // -----------------------------------------------------------
  // Notification hub: server-to-client callbacks (INotificationClient)
  // -----------------------------------------------------------
  #registerNotificationHandlers(c) {
    c.on('ReceiveNotification', (title, message, category) =>
      this.#pushNotification({ title, message, category, scheduled: false }),
    );
    c.on('ReceiveScheduledNotification', (title, message, category) =>
      this.#pushNotification({ title, message, category, scheduled: true }),
    );
    c.on('ReceiveProgress', (title, percentComplete, message) => {
      this.progress = { title, percent: percentComplete, message };
      this.ea.publish('signalr:progress', this.progress);
    });
  }

  #registerLifecycle(c) {
    c.onreconnecting((error) => {
      this.connectionState = 'reconnecting';
      this.reconnectState = 'reconnecting';
      this.#setBanner('Connection lost — reconnecting…', 'error');
      this.ea.publish('signalr:reconnecting', { error: error?.message });
    });
    c.onreconnected((connectionId) => {
      this.connectionState = 'connected';
      this.reconnectState = 'reconnected';
      this.connectionId = connectionId;
      this.#setBanner('Reconnected.', 'success');
      this.ea.publish('signalr:reconnected', { connectionId });
    });
    c.onclose((error) => {
      this.connectionState = 'disconnected';
      if (error) {
        this.reconnectState = 'failed';
        this.#setBanner(`Disconnected: ${error.message}`, 'error');
      }
      this.ea.publish('signalr:closed', { error: error?.message });
    });
  }

  // ----- Chat hub invocations (client-to-server) -----
  sendMessage(content, roomName, isBroadcast, isPrivate, recipientUsername) {
    // invoke() expects a result (returns the saved message id); send() would be fire-and-forget.
    return this.#chat.invoke('SendMessage', {
      content,
      roomName,
      isBroadcast,
      isPrivate,
      recipientUsername,
    });
  }

  joinRoom(roomName) {
    return this.#chat.invoke('JoinRoom', roomName);
  }

  leaveRoom(roomName) {
    return this.#chat.invoke('LeaveRoom', roomName);
  }

  createRoom(name, description) {
    return this.#chat.invoke('CreateRoom', { name, description });
  }

  typing(roomName, isTyping) {
    return this.#chat.invoke('Typing', roomName, isTyping);
  }

  markAsRead(messageId) {
    return this.#chat.invoke('MarkAsRead', messageId);
  }

  refreshConnectionInfo() {
    return this.#chat.invoke('GetConnectionInfo');
  }

  refreshOnlineUsers() {
    return this.#chat.invoke('GetOnlineUsers');
  }

  ping() {
    return this.#chat.invoke('Ping');
  }

  throwDemoError() {
    return this.#chat.invoke('ThrowDemoError');
  }

  /**
   * Server-to-client streaming. Unlike invoke() (one request → one response), stream() opens a
   * channel: the server's IAsyncEnumerable yields many items over time until it completes,
   * errors, or the subscription is disposed (which cancels the server's CancellationToken).
   */
  streamNumbers(count, delayMs, observer) {
    return this.#chat.stream('StreamNumbers', count, delayMs).subscribe(observer);
  }

  /**
   * Client-to-server streaming. We pass a Subject as the argument; every subject.next(value)
   * becomes one item the server reads from its ChannelReader. The server returns the running
   * total once we call subject.complete().
   */
  async uploadNumbers(values, delayMs = 250) {
    const subject = new signalR.Subject();
    const resultPromise = this.#chat.invoke('UploadNumbers', subject);
    (async () => {
      for (const value of values) {
        subject.next(value);
        await new Promise((r) => setTimeout(r, delayMs));
      }
      subject.complete();
    })();
    return resultPromise;
  }

  // ----- Notification hub invocations -----
  broadcastNotification(title, message, category) {
    return this.#notify.invoke('BroadcastNotification', { title, message, category });
  }

  sendPersonalNotification(userName, title, message, category) {
    return this.#notify.invoke('SendPersonalNotification', userName, { title, message, category });
  }

  sendScheduledNotification(userName, title, message, category, delaySeconds) {
    return this.#notify.invoke('SendScheduledNotification', {
      userName,
      notification: { title, message, category },
      delaySeconds,
    });
  }

  sendProgressUpdate(title, percentComplete, message) {
    return this.#notify.invoke('SendProgressUpdate', { title, percentComplete, message });
  }

  streamProgress(totalSteps, delayMs, observer) {
    return this.#notify.stream('StreamProgress', totalSteps, delayMs).subscribe(observer);
  }

  // ----- internal helpers -----
  #pushMessage(entry) {
    this.messages = [...this.messages, { sentAt: new Date().toISOString(), ...entry }].slice(-200);
    this.ea.publish('signalr:message', entry);
  }

  #pushNotification(entry) {
    this.notifications = [
      { receivedAt: new Date().toISOString(), ...entry },
      ...this.notifications,
    ].slice(0, 100);
    this.ea.publish('signalr:notification', entry);
  }

  #pushError(message) {
    this.errors = [...this.errors, { message, at: new Date().toISOString() }].slice(-50);
    this.#setBanner(message, 'error');
  }

  #setTyping(user, isTyping) {
    const others = this.typingUsers.filter((u) => u !== user);
    this.typingUsers = isTyping ? [...others, user] : others;
  }

  #setBanner(text, type) {
    this.banner = text;
    this.bannerType = type;
    if (type !== 'error') {
      setTimeout(() => {
        if (this.banner === text) this.banner = '';
      }, 4000);
    }
  }
}

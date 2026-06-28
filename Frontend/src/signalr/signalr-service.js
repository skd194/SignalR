import { inject } from 'aurelia-framework';
import { EventAggregator } from 'aurelia-event-aggregator';
import * as signalR from '@microsoft/signalr';

@inject(EventAggregator)
export class SignalRService {
  constructor(eventAggregator) {
    this.eventAggregator = eventAggregator;
    this.connection = null;
    this.connectionState = 'disconnected';
    this.connectionId = null;
    this.transport = 'none';
    this.connectedSince = null;
    this.reconnectState = 'inactive';
    this.messages = [];
    this.notifications = [];
    this.onlineUsers = [];
    this.errors = [];
  }

  async start(token) {
    if (this.connection) {
      return;
    }

    this.connection = new signalR.HubConnectionBuilder()
      .withUrl('/hubs/chat', {
        accessTokenFactory: () => token,
        transport:
          signalR.HttpTransportType.WebSockets |
          signalR.HttpTransportType.ServerSentEvents |
          signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect()
      .configureLogging(signalR.LogLevel.Information)
      .build();

    this.connection.onclose(() => this.handleClose());
    this.connection.onreconnecting(() => this.handleReconnecting());
    this.connection.onreconnected(() => this.handleReconnected());
    this.connection.on('ReceiveMessage', (user, message, sentAt, roomName) =>
      this.handleMessage(user, message, sentAt, roomName),
    );
    this.connection.on('ReceiveBroadcast', (user, message, sentAt) =>
      this.handleBroadcast(user, message, sentAt),
    );
    this.connection.on('ReceivePrivateMessage', (user, message, sentAt) =>
      this.handlePrivateMessage(user, message, sentAt),
    );
    this.connection.on('ReceiveTypingIndicator', (user, isTyping, roomName) =>
      this.handleTyping(user, isTyping, roomName),
    );
    this.connection.on(
      'ReceiveOnlineUsers',
      (users) => (this.onlineUsers = users),
    );
    this.connection.on('ReceiveServerTime', (serverTime, connectedUsers) =>
      this.eventAggregator.publish('server-time', {
        serverTime,
        connectedUsers,
      }),
    );
    this.connection.on('ReceiveError', (message) => this.errors.push(message));

    await this.connection.start();
    this.connectionState = 'connected';
    this.connectionId = this.connection.connectionId;
    this.connectedSince = new Date();
    this.transport = 'websockets';
    this.eventAggregator.publish('signalr-connected', {
      connectionId: this.connectionId,
    });
  }

  async stop() {
    if (!this.connection) {
      return;
    }
    await this.connection.stop();
    this.connection = null;
    this.connectionState = 'disconnected';
    this.connectionId = null;
    this.transport = 'none';
  }

  async sendMessage(
    content,
    roomName,
    isBroadcast,
    isPrivate,
    recipientUsername,
  ) {
    return this.connection.invoke('SendMessage', {
      content,
      roomName,
      isBroadcast,
      isPrivate,
      recipientUsername,
    });
  }

  async joinRoom(roomName) {
    return this.connection.invoke('JoinRoom', roomName);
  }

  async leaveRoom(roomName) {
    return this.connection.invoke('LeaveRoom', roomName);
  }

  async typing(roomName, isTyping) {
    return this.connection.invoke('Typing', roomName, isTyping);
  }

  async getOnlineUsers() {
    return this.connection.invoke('GetOnlineUsers');
  }

  handleMessage(user, message, sentAt, roomName) {
    this.messages.push({ user, message, sentAt, roomName, type: 'room' });
    this.eventAggregator.publish('chat-message', {
      user,
      message,
      sentAt,
      roomName,
    });
  }

  handleBroadcast(user, message, sentAt) {
    this.messages.push({ user, message, sentAt, type: 'broadcast' });
    this.eventAggregator.publish('chat-message', { user, message, sentAt });
  }

  handlePrivateMessage(user, message, sentAt) {
    this.messages.push({ user, message, sentAt, type: 'private' });
    this.eventAggregator.publish('chat-message', { user, message, sentAt });
  }

  handleTyping(user, isTyping, roomName) {
    this.eventAggregator.publish('typing-indicator', {
      user,
      isTyping,
      roomName,
    });
  }

  handleClose() {
    this.connectionState = 'disconnected';
    this.eventAggregator.publish('signalr-closed', {});
  }

  handleReconnecting() {
    this.reconnectState = 'reconnecting';
    this.eventAggregator.publish('signalr-reconnecting', {});
  }

  handleReconnected() {
    this.reconnectState = 'reconnected';
    this.connectionState = 'connected';
    this.connectionId = this.connection.connectionId;
    this.eventAggregator.publish('signalr-reconnected', {});
  }
}

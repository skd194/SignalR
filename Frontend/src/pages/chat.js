import { resolve, IEventAggregator } from 'aurelia';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Chat {
  auth = resolve(AuthService);
  signalR = resolve(SignalRService);
  ea = resolve(IEventAggregator);

  message = '';
  roomName = 'general';
  newRoomName = '';
  newRoomDescription = '';
  recipient = '';
  privateMessage = '';
  mode = 'room'; // room | broadcast

  // streaming demo state
  streamCount = 10;
  streamDelay = 300;
  streamItems = [];
  #streamSub = null;
  uploadResult = '';
  readReceipts = [];

  #typingTimer = null;
  #subscriptions = [];

  async attached() {
    if (this.auth.token) {
      try {
        await this.signalR.start(this.auth.token);
        await this.signalR.joinRoom(this.roomName);
        await this.signalR.refreshOnlineUsers();
      } catch {
        /* banner shows failure */
      }
    }
    this.#subscriptions.push(
      this.ea.subscribe('signalr:read-receipt', ({ user, messageId }) =>
        this.readReceipts.unshift(`${user} read message #${messageId}`),
      ),
    );
  }

  detached() {
    this.#streamSub?.dispose();
    this.#subscriptions.forEach((s) => s.dispose());
  }

  get messages() {
    return this.signalR.messages;
  }

  async send() {
    const text = this.message.trim();
    if (!text) return;
    try {
      const isBroadcast = this.mode === 'broadcast';
      const id = await this.signalR.sendMessage(
        text,
        isBroadcast ? null : this.roomName,
        isBroadcast,
        false,
        null,
      );
      this.lastMessageId = id;
      this.message = '';
      await this.signalR.typing(this.roomName, false);
    } catch (error) {
      this.signalR.errors.push({ message: error.message });
    }
  }

  async sendPrivate() {
    const text = this.privateMessage.trim();
    if (!text || !this.recipient.trim()) return;
    try {
      await this.signalR.sendMessage(text, null, false, true, this.recipient.trim());
      this.privateMessage = '';
    } catch (error) {
      this.signalR.errors.push({ message: error.message });
    }
  }

  onTyping() {
    this.signalR.typing(this.roomName, true).catch(() => {});
    clearTimeout(this.#typingTimer);
    this.#typingTimer = setTimeout(
      () => this.signalR.typing(this.roomName, false).catch(() => {}),
      1200,
    );
  }

  async joinRoom() {
    try {
      await this.signalR.joinRoom(this.roomName);
    } catch (error) {
      this.signalR.errors.push({ message: error.message });
    }
  }

  async leaveRoom() {
    try {
      await this.signalR.leaveRoom(this.roomName);
    } catch (error) {
      this.signalR.errors.push({ message: error.message });
    }
  }

  async createRoom() {
    const name = this.newRoomName.trim();
    if (!name) return;
    try {
      await this.signalR.createRoom(name, this.newRoomDescription.trim());
      this.roomName = name.toLowerCase();
      this.newRoomName = '';
      this.newRoomDescription = '';
    } catch (error) {
      this.signalR.errors.push({ message: error.message });
    }
  }

  async markLastRead() {
    if (this.lastMessageId) {
      await this.signalR.markAsRead(this.lastMessageId).catch(() => {});
    }
  }

  // ----- Server → client streaming -----
  startStream() {
    this.streamItems = [];
    this.#streamSub?.dispose();
    this.#streamSub = this.signalR.streamNumbers(
      Number(this.streamCount),
      Number(this.streamDelay),
      {
        next: (item) => this.streamItems.push(item),
        complete: () => this.streamItems.push({ message: '— stream complete —' }),
        error: (err) => this.streamItems.push({ message: `stream error: ${err.message}` }),
      },
    );
  }

  cancelStream() {
    // Disposing the subscription cancels the server's CancellationToken mid-stream.
    this.#streamSub?.dispose();
    this.#streamSub = null;
    this.streamItems.push({ message: '— cancelled by client —' });
  }

  // ----- Client → server streaming -----
  async uploadNumbers() {
    this.uploadResult = 'uploading…';
    try {
      const total = await this.signalR.uploadNumbers([1, 2, 3, 4, 5], 200);
      this.uploadResult = `Server summed the uploaded numbers to ${total}`;
    } catch (error) {
      this.uploadResult = `Failed: ${error.message}`;
    }
  }
}

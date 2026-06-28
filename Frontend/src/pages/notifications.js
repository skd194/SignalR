import { resolve } from 'aurelia';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Notifications {
  auth = resolve(AuthService);
  signalR = resolve(SignalRService);

  title = 'Hello';
  body = 'A broadcast from the notification hub';
  category = 'info';

  personalUser = '';
  scheduleDelay = 5;

  streamSteps = 8;
  streamDelay = 400;
  #progressSub = null;

  async attached() {
    if (this.auth.token) {
      try {
        await this.signalR.start(this.auth.token);
      } catch {
        /* banner shows failure */
      }
    }
  }

  detached() {
    this.#progressSub?.dispose();
  }

  get notifications() {
    return this.signalR.notifications;
  }

  broadcast() {
    this.signalR
      .broadcastNotification(this.title, this.body, this.category)
      .catch((e) => this.signalR.errors.push({ message: e.message }));
  }

  sendPersonal() {
    const user = (this.personalUser || this.auth.user?.username || '').trim();
    this.signalR
      .sendPersonalNotification(user, this.title, this.body, 'personal')
      .catch((e) => this.signalR.errors.push({ message: e.message }));
  }

  schedule() {
    const user = (this.personalUser || this.auth.user?.username || '').trim();
    this.signalR
      .sendScheduledNotification(user, this.title, this.body, 'scheduled', Number(this.scheduleDelay))
      .catch((e) => this.signalR.errors.push({ message: e.message }));
  }

  // Server pushes a progress value once via Clients.Caller.
  sendProgress() {
    this.signalR
      .sendProgressUpdate('Manual progress', 42, 'Sent via SendProgressUpdate')
      .catch((e) => this.signalR.errors.push({ message: e.message }));
  }

  // Server streams many progress items via IAsyncEnumerable.
  streamProgress() {
    this.#progressSub?.dispose();
    this.#progressSub = this.signalR.streamProgress(
      Number(this.streamSteps),
      Number(this.streamDelay),
      {
        next: (item) =>
          (this.signalR.progress = {
            title: 'Streamed progress',
            percent: item.percentComplete,
            message: item.message,
          }),
        complete: () => {},
        error: (err) => this.signalR.errors.push({ message: err.message }),
      },
    );
  }
}

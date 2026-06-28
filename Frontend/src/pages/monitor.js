import { resolve } from 'aurelia';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Monitor {
  auth = resolve(AuthService);
  signalR = resolve(SignalRService);

  connectedDuration = 'n/a';
  #timer = null;

  async attached() {
    if (this.auth.token && !this.signalR.isConnected) {
      try {
        await this.signalR.start(this.auth.token);
      } catch {
        /* banner shows failure */
      }
    }
    if (this.signalR.isConnected) {
      this.signalR.refreshConnectionInfo().catch(() => {});
    }
    this.#timer = setInterval(() => {
      if (this.signalR.connectedSince && this.signalR.isConnected) {
        const seconds = Math.round((Date.now() - this.signalR.connectedSince.getTime()) / 1000);
        this.connectedDuration = `${seconds}s`;
      } else {
        this.connectedDuration = 'n/a';
      }
    }, 1000);
  }

  detached() {
    clearInterval(this.#timer);
  }

  refresh() {
    this.signalR.refreshConnectionInfo().catch(() => {});
  }

  async reconnect() {
    await this.signalR.stop();
    await this.signalR.start(this.auth.token).catch(() => {});
  }
}

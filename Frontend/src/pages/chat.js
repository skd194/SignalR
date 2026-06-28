import { inject } from 'aurelia-framework';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

@inject(AuthService, SignalRService)
export class Chat {
  constructor(authService, signalRService) {
    this.authService = authService;
    this.signalRService = signalRService;
    this.message = '';
    this.roomName = 'general';
    this.broadcast = false;
  }

  attached() {
    if (this.authService.token) {
      this.signalRService.start(this.authService.token);
    }
  }

  async sendMessage() {
    await this.signalRService.sendMessage(
      this.message,
      this.roomName,
      this.broadcast,
      false,
      null,
    );
    this.message = '';
  }

  async joinRoom() {
    await this.signalRService.joinRoom(this.roomName);
  }

  toggleBroadcast() {
    this.broadcast = !this.broadcast;
  }
}

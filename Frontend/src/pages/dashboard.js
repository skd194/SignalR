import { inject } from 'aurelia-framework';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

@inject(AuthService, SignalRService)
export class Dashboard {
  constructor(authService, signalRService) {
    this.authService = authService;
    this.signalRService = signalRService;
  }

  attached() {
    if (this.authService.token) {
      this.signalRService.start(this.authService.token);
    }
  }
}

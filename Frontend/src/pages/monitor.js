import { inject } from 'aurelia-framework';
import { SignalRService } from '../signalr/signalr-service';

@inject(SignalRService)
export class Monitor {
  constructor(signalRService) {
    this.signalRService = signalRService;
    this.connectedDuration = 'n/a';
  }

  attached() {
    this.timer = setInterval(() => {
      if (this.signalRService.connectedSince) {
        const elapsed = Math.round(
          (Date.now() - this.signalRService.connectedSince.getTime()) / 1000,
        );
        this.connectedDuration = `${elapsed}s`;
      }
    }, 1000);
  }

  detached() {
    clearInterval(this.timer);
  }
}

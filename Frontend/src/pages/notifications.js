import { inject } from 'aurelia-framework';
import { EventAggregator } from 'aurelia-event-aggregator';
import { SignalRService } from '../signalr/signalr-service';

@inject(EventAggregator, SignalRService)
export class Notifications {
  constructor(eventAggregator, signalRService) {
    this.eventAggregator = eventAggregator;
    this.signalRService = signalRService;
    this.notifications = [];
  }

  attached() {
    this.subscription = this.eventAggregator.subscribe(
      'signalr-connected',
      () => {
        this.notifications.push({
          title: 'Connected',
          message: 'SignalR connection established.',
        });
      },
    );
  }

  detached() {
    this.subscription.dispose();
  }
}

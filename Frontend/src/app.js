import { inject } from 'aurelia-framework';
import { Router } from 'aurelia-router';
import { EventAggregator } from 'aurelia-event-aggregator';
import { AuthService } from './services/auth-service';
import { SignalRService } from './signalr/signalr-service';

@inject(Router, EventAggregator, AuthService, SignalRService)
export class App {
  constructor(router, eventAggregator, authService, signalRService) {
    this.router = router;
    this.eventAggregator = eventAggregator;
    this.authService = authService;
    this.signalRService = signalRService;
    this.router.configure((config) => {
      config.title = 'SignalR Learning Sample';
      config.map([
        {
          route: ['', 'login'],
          name: 'login',
          moduleId: './pages/login',
          nav: true,
          title: 'Login',
        },
        {
          route: 'register',
          name: 'register',
          moduleId: './pages/register',
          nav: true,
          title: 'Register',
        },
        {
          route: 'dashboard',
          name: 'dashboard',
          moduleId: './pages/dashboard',
          nav: true,
          title: 'Dashboard',
        },
        {
          route: 'chat',
          name: 'chat',
          moduleId: './pages/chat',
          nav: true,
          title: 'Chat',
        },
        {
          route: 'notifications',
          name: 'notifications',
          moduleId: './pages/notifications',
          nav: true,
          title: 'Notifications',
        },
        {
          route: 'monitor',
          name: 'monitor',
          moduleId: './pages/monitor',
          nav: true,
          title: 'Connection Monitor',
        },
      ]);
    });
  }

  attached() {
    this.authService.initialize();
  }
}

import { Aurelia, Registration, IEventAggregator, EventAggregator } from 'aurelia';
import { RouterConfiguration } from '@aurelia/router';
import { App } from './app';
import { AuthService } from './services/auth-service';
import { SignalRService } from './signalr/signalr-service';
import './styles/styles.css';

new Aurelia()
  .register(
    // Path-based routing (the router default). The Vite dev server's SPA fallback serves index.html
    // for deep links like /chat, so refreshes work. In-page links use absolute `load="/route"` so they
    // resolve from the root regardless of which component renders them.
    RouterConfiguration,
    // Explicit so SignalRService can resolve(IEventAggregator) regardless of default registrations.
    Registration.singleton(IEventAggregator, EventAggregator),
    Registration.singleton(AuthService, AuthService),
    Registration.singleton(SignalRService, SignalRService),
  )
  .app({ component: App, host: document.querySelector('app-root') })
  .start();

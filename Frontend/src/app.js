import { resolve } from 'aurelia';
import { AuthService } from './services/auth-service';
import { SignalRService } from './signalr/signalr-service';
import { Login } from './pages/login';
import { Register } from './pages/register';
import { Dashboard } from './pages/dashboard';
import { Chat } from './pages/chat';
import { Notifications } from './pages/notifications';
import { Monitor } from './pages/monitor';

export class App {
  static routes = [
    { path: ['', 'dashboard'], component: Dashboard, title: 'Dashboard' },
    { path: 'login', component: Login, title: 'Login' },
    { path: 'register', component: Register, title: 'Register' },
    { path: 'chat', component: Chat, title: 'Chat' },
    { path: 'notifications', component: Notifications, title: 'Notifications' },
    { path: 'monitor', component: Monitor, title: 'Connection Monitor' },
  ];

  auth = resolve(AuthService);
  signalR = resolve(SignalRService);

  async logout() {
    await this.signalR.stop();
    this.auth.logout();
    window.location.hash = '#/login';
  }
}

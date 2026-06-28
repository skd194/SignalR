import { resolve } from 'aurelia';
import { IRouter } from '@aurelia/router';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Register {
  router = resolve(IRouter);
  auth = resolve(AuthService);
  signalR = resolve(SignalRService);

  username = '';
  email = '';
  password = '';
  error = '';
  busy = false;

  async register(event) {
    event?.preventDefault();
    this.error = '';
    this.busy = true;
    try {
      await this.auth.register(this.username, this.email, this.password);
      await this.signalR.start(this.auth.token);
      await this.router.load('/dashboard');
    } catch (error) {
      this.error = error.message;
    } finally {
      this.busy = false;
    }
  }
}

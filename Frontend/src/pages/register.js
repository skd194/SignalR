import { resolve } from 'aurelia';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Register {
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
      // useUrlFragmentHash routing: set the hash directly for a clean #/dashboard URL.
      window.location.hash = '#/dashboard';
    } catch (error) {
      this.error = error.message;
    } finally {
      this.busy = false;
    }
  }
}

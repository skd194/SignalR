import { resolve } from 'aurelia';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Login {
  auth = resolve(AuthService);
  signalR = resolve(SignalRService);

  username = '';
  password = '';
  error = '';
  busy = false;

  async login(event) {
    event?.preventDefault();
    this.error = '';
    this.busy = true;
    try {
      await this.auth.login(this.username, this.password);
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

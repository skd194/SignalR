import { resolve } from 'aurelia';
import { AuthService } from '../services/auth-service';
import { SignalRService } from '../signalr/signalr-service';

export class Dashboard {
  auth = resolve(AuthService);
  signalR = resolve(SignalRService);

  pingResult = '';
  errorResult = '';

  concepts = [
    ['Hubs', 'ChatHub & NotificationHub — strongly typed Hub<TClient>'],
    ['Client → server', 'invoke("SendMessage", …) from the chat page'],
    ['Server → client', 'Clients.Caller / Clients.All / Clients.Group callbacks'],
    ['Groups', 'Join/leave rooms; messages scoped to a group'],
    ['Private messages', 'Clients.User(userId) routed via the JWT name identifier'],
    ['Streaming', 'Server→client number stream and client→server upload'],
    ['Background service', 'Server time + heartbeat every 10s via IHubContext'],
    ['Auth', 'JWT passed as access_token; [Authorize] hubs'],
    ['Reconnect', 'withAutomaticReconnect — watch the Connection Monitor'],
  ];

  async attached() {
    if (this.auth.token && !this.signalR.isConnected) {
      try {
        await this.signalR.start(this.auth.token);
      } catch {
        /* banner already shows the failure */
      }
    }
  }

  async ping() {
    try {
      const serverTimestamp = await this.signalR.ping();
      this.pingResult = `Round-trip OK · server time ${serverTimestamp}`;
    } catch (error) {
      this.pingResult = `Failed: ${error.message}`;
    }
  }

  async triggerError() {
    try {
      await this.signalR.throwDemoError();
    } catch (error) {
      // HubException messages cross the wire intact; other exceptions would be generic.
      this.errorResult = error.message;
    }
  }
}

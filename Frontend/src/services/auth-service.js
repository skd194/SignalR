import { inject } from 'aurelia-framework';
import { HttpClient } from 'aurelia-fetch-client';
import { EventAggregator } from 'aurelia-event-aggregator';

@inject(HttpClient, EventAggregator)
export class AuthService {
  constructor(httpClient, eventAggregator) {
    this.httpClient = httpClient;
    this.eventAggregator = eventAggregator;
    this.baseUrl = '/api';
    this.user = null;
    this.token = localStorage.getItem('jwt') || '';
    this.httpClient.configure((config) => {
      config.withBaseUrl(this.baseUrl);
      config.withDefaults({
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.token ? `Bearer ${this.token}` : '',
        },
      });
    });
  }

  initialize() {
    const saved = localStorage.getItem('user');
    if (saved) {
      this.user = JSON.parse(saved);
    }
  }

  async login(username, password) {
    const response = await this.httpClient.fetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload || 'Login failed');
    }
    this.token = payload.token;
    this.user = { username: payload.username, email: payload.email };
    localStorage.setItem('jwt', this.token);
    localStorage.setItem('user', JSON.stringify(this.user));
    return this.user;
  }

  async register(username, email, password) {
    const response = await this.httpClient.fetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload || 'Registration failed');
    }
    this.token = payload.token;
    this.user = { username: payload.username, email: payload.email };
    localStorage.setItem('jwt', this.token);
    localStorage.setItem('user', JSON.stringify(this.user));
    return this.user;
  }

  logout() {
    this.token = '';
    this.user = null;
    localStorage.removeItem('jwt');
    localStorage.removeItem('user');
  }
}

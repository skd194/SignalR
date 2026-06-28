export class AuthService {
  token = localStorage.getItem('jwt') || '';
  user = this.readUser();

  get isAuthenticated() {
    return Boolean(this.token && this.user);
  }

  login(username, password) {
    return this.authenticate('/auth/login', { username, password });
  }

  register(username, email, password) {
    return this.authenticate('/auth/register', { username, email, password });
  }

  get(path) {
    return this.request(path);
  }

  async request(path, options = {}) {
    const response = await fetch(`/api${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...options.headers,
      },
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('json') ? await response.json() : await response.text();
    if (!response.ok) {
      const details = payload?.errors
        ? Object.values(payload.errors).flat().join(' ')
        : payload?.title || payload || `Request failed (${response.status})`;
      throw new Error(details);
    }
    return payload;
  }

  logout() {
    this.token = '';
    this.user = null;
    localStorage.removeItem('jwt');
    localStorage.removeItem('user');
  }

  async authenticate(path, body) {
    const payload = await this.request(path, { method: 'POST', body: JSON.stringify(body) });
    this.token = payload.token;
    this.user = { username: payload.username, email: payload.email };
    localStorage.setItem('jwt', this.token);
    localStorage.setItem('user', JSON.stringify(this.user));
    return this.user;
  }

  readUser() {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch {
      localStorage.removeItem('user');
      return null;
    }
  }
}

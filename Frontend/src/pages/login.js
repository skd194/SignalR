import { inject } from 'aurelia-framework';
import { Router } from 'aurelia-router';
import { AuthService } from '../services/auth-service';

@inject(Router, AuthService)
export class Login {
  constructor(router, authService) {
    this.router = router;
    this.authService = authService;
    this.username = '';
    this.password = '';
    this.error = '';
  }

  async login() {
    try {
      await this.authService.login(this.username, this.password);
      this.router.navigateToRoute('dashboard');
    } catch (error) {
      this.error = error.message;
    }
  }
}

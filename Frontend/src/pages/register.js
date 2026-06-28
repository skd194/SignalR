import { inject } from 'aurelia-framework';
import { Router } from 'aurelia-router';
import { AuthService } from '../services/auth-service';

@inject(Router, AuthService)
export class Register {
  constructor(router, authService) {
    this.router = router;
    this.authService = authService;
    this.username = '';
    this.email = '';
    this.password = '';
    this.error = '';
  }

  async register() {
    try {
      await this.authService.register(this.username, this.email, this.password);
      this.router.navigateToRoute('dashboard');
    } catch (error) {
      this.error = error.message;
    }
  }
}

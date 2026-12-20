import { Component, DestroyRef, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ArrowRight, CircleAlert, Eye, EyeOff, LucideAngularModule, Plus, ShieldCheck } from 'lucide-angular';
import { AuthService } from '../../../core/services/auth.service';
import { KeycloakService } from '../../../core/services/keycloak.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, LucideAngularModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly keycloak = inject(KeycloakService);
  @ViewChild('usernameField') private usernameField?: ElementRef<HTMLInputElement>;
  @ViewChild('passwordField') private passwordField?: ElementRef<HTMLInputElement>;
  readonly ArrowRight = ArrowRight;
  readonly CircleAlert = CircleAlert;
  readonly Eye = Eye;
  readonly EyeOff = EyeOff;
  readonly Plus = Plus;
  readonly ShieldCheck = ShieldCheck;
  readonly keycloakEnabled = environment.keycloak.enabled;
  readonly form: FormGroup;
  readonly loading = signal(false);
  readonly ssoLoading = signal(false);
  readonly error = signal('');
  readonly ssoError = signal('');
  readonly showPass = signal(false);

  constructor(
    private fb:      FormBuilder,
    private auth:    AuthService,
    private router:  Router
  ) {
    this.form = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(3)]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });
  }

  ngOnInit(): void {
    if (this.auth.isLoggedIn() || (this.keycloakEnabled && this.keycloak.isAuthenticated())) {
      void this.openDashboard();
    }
  }

  get f() { return this.form.controls; }

  onSubmit(): void {
    if (this.loading() || this.ssoLoading()) return;
    this.error.set('');
    this.ssoError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const field = this.f['username'].invalid ? this.usernameField : this.passwordField;
      field?.nativeElement.focus();
      return;
    }

    this.loading.set(true);
    this.showPass.set(false);

    this.auth.login(this.form.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { void this.openDashboard(); },
      error: (err) => {
        this.loading.set(false);
        if (err.status === 401) {
          this.error.set('Usuario o contraseña incorrectos.');
        } else {
          this.error.set('No se pudo conectar con el servidor.');
        }
      }
    });
  }

  async onSsoLogin(): Promise<void> {
    if (!this.keycloakEnabled || this.loading() || this.ssoLoading()) return;
    this.error.set('');
    this.ssoError.set('');
    this.showPass.set(false);
    this.ssoLoading.set(true);
    try {
      await this.keycloak.login();
    } catch {
      this.ssoError.set('No se pudo abrir Keycloak. Vuelve a intentarlo o usa tu cuenta local.');
    } finally {
      this.ssoLoading.set(false);
    }
  }

  private async openDashboard(): Promise<void> {
    try {
      if (await this.router.navigate(['/dashboard'])) return;
    } catch {
      // La sesión puede haberse iniciado aunque falle la navegación.
    }
    this.loading.set(false);
    this.error.set('No se pudo abrir el panel principal. Inténtalo de nuevo.');
  }
}

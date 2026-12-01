import { Injectable, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { tap, map } from 'rxjs/operators';
import { from, Observable } from 'rxjs';
import { Api } from '../../api/api';
import { apiauthlogin } from '../../api/functions';
import { AuthResponse, CurrentUser, LoginRequest } from '../models/auth.model';

const TOKEN_KEY = 'fs_token';
const USER_KEY  = 'fs_user';

@Injectable({ providedIn: 'root' })
export class AuthService {

  // Señales reactivas (Angular 17+)
  private _user = signal<CurrentUser | null>(this.loadUser());
  readonly currentUser = this._user.asReadonly();
  readonly isLoggedIn  = computed(() => this._user() !== null);
  readonly isAdmin     = computed(() => this._user()?.rol === 'ADMIN');

  constructor(private api: Api, private router: Router) {}

  login(req: LoginRequest): Observable<AuthResponse> {
    return from(this.api.invoke(apiauthlogin, { body: req })).pipe(
      map(res => res as unknown as AuthResponse),
      tap(res => {
        localStorage.setItem(TOKEN_KEY, res.token);
        const user: CurrentUser = {
          username: res.username,
          nombreCompleto: res.nombreCompleto,
          rol: res.rol
        };
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        this._user.set(user);
      })
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this._user.set(null);
    void this.router.navigate(['/login']);
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  private loadUser(): CurrentUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
}

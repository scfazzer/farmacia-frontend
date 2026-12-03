import { Injectable, signal, computed } from '@angular/core';
import Keycloak, { KeycloakInitOptions, KeycloakLoginOptions, KeycloakTokenParsed } from 'keycloak-js';
import { environment } from '../../../environments/environment';

export interface KeycloakUserInfo {
  username: string;
  email?: string;
  fullName?: string;
  roles: string[];
}

@Injectable({ providedIn: 'root' })
export class KeycloakService {
  private keycloakInstance: Keycloak | null = null;

  // Signals reactivos para componentes de Angular 17
  private _isInitialized = signal(false);
  private _authenticated = signal(false);
  private _currentUser = signal<KeycloakUserInfo | null>(null);

  readonly isInitialized = this._isInitialized.asReadonly();
  readonly isAuthenticated = this._authenticated.asReadonly();
  readonly currentUser = this._currentUser.asReadonly();
  readonly isAdmin = computed(() => this.hasRole('ADMIN'));
  readonly isEmpleado = computed(() => this.hasRole('EMPLEADO'));

  get keycloak(): Keycloak {
    if (!this.keycloakInstance) {
      this.keycloakInstance = new Keycloak({
        url: environment.keycloak?.url || 'http://localhost:8180',
        realm: environment.keycloak?.realm || 'farmacia-realm',
        clientId: environment.keycloak?.clientId || 'farmacia-frontend'
      });
    }
    return this.keycloakInstance;
  }

  async init(): Promise<boolean> {
    if (!environment.keycloak.enabled) {
      this._isInitialized.set(true);
      return false;
    }
    try {
      const options: KeycloakInitOptions = {
        onLoad: 'check-sso',
        checkLoginIframe: false,
        pkceMethod: 'S256'
      };

      const authenticated = await this.keycloak.init(options);
      this._authenticated.set(authenticated);
      this._isInitialized.set(true);

      if (authenticated) {
        this.updateUserState();
      }

      // Listener para renovación de token
      this.keycloak.onTokenExpired = () => {
        void this.refreshOrLogout();
      };

      return authenticated;
    } catch (err) {
      console.warn('Keycloak init advertencia (puede estar offline o aún iniciando):', err);
      this._isInitialized.set(true);
      this._authenticated.set(false);
      return false;
    }
  }

  private async refreshOrLogout(): Promise<void> {
    try {
      await this.updateToken(30);
    } catch {
      await this.logout();
    }
  }

  async login(options?: KeycloakLoginOptions): Promise<void> {
    await this.keycloak.login({
      redirectUri: window.location.origin,
      ...options
    });
  }

  async logout(): Promise<void> {
    this._authenticated.set(false);
    this._currentUser.set(null);
    await this.keycloak.logout({
      redirectUri: window.location.origin
    });
  }

  getToken(): string | null {
    return this.keycloak.token || null;
  }

  isLoggedIn(): boolean {
    return !!this.keycloak.token && (this.keycloak.authenticated ?? false);
  }

  getUsername(): string | null {
    const parsed = this.getTokenParsed();
    return (parsed && parsed['preferred_username']) ? String(parsed['preferred_username']) : null;
  }

  getUserEmail(): string | null {
    const parsed = this.getTokenParsed();
    return (parsed && parsed['email']) ? String(parsed['email']) : null;
  }

  getFullName(): string | null {
    const parsed = this.getTokenParsed();
    return (parsed && parsed['name']) ? String(parsed['name']) : this.getUsername();
  }

  getTokenParsed(): KeycloakTokenParsed | undefined {
    return this.keycloak.tokenParsed;
  }

  getRoles(): string[] {
    const parsed = this.getTokenParsed();
    if (!parsed) return [];

    const realmRoles = parsed.realm_access?.roles || [];
    const clientRoles = parsed.resource_access?.[environment.keycloak.clientId]?.roles || [];

    const allRoles = new Set<string>();
    [...realmRoles, ...clientRoles].forEach(r => {
      allRoles.add(r.toUpperCase());
    });

    return Array.from(allRoles);
  }

  hasRole(role: string): boolean {
    const cleanRole = role.toUpperCase().replace(/^ROLE_/, '');
    const userRoles = this.getRoles();
    return userRoles.includes(cleanRole);
  }

  hasAnyRole(roles: string[]): boolean {
    return roles.some(role => this.hasRole(role));
  }

  async updateToken(minValidity: number = 20): Promise<boolean> {
    try {
      if (!this.keycloak.authenticated) {
        return false;
      }
      const refreshed = await this.keycloak.updateToken(minValidity);
      if (refreshed) {
        this.updateUserState();
      }
      return true;
    } catch (err) {
      console.error('Error al actualizar el token de Keycloak:', err);
      return false;
    }
  }

  private updateUserState(): void {
    const parsed = this.getTokenParsed();
    if (!parsed) return;

    const username = (parsed['preferred_username'] ? String(parsed['preferred_username']) : 'usuario');
    const email = parsed['email'] ? String(parsed['email']) : undefined;
    const fullName = (parsed['name'] ? String(parsed['name']) : username);

    this._currentUser.set({
      username,
      email,
      fullName,
      roles: this.getRoles()
    });
  }
}

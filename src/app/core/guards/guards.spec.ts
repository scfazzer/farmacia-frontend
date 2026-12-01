import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { authGuard, adminGuard } from './auth.guard';
import { keycloakAuthGuard } from './keycloak-auth.guard';
import { AuthService } from '../services/auth.service';
import { KeycloakService } from '../services/keycloak.service';

describe('Route Guards', () => {
  let routerMock: { createUrlTree: jest.Mock; navigate: jest.Mock };
  let authMock: { isLoggedIn: jest.Mock; isAdmin: jest.Mock };
  let keycloakMock: { isLoggedIn: jest.Mock; login: jest.Mock; hasAnyRole: jest.Mock };

  beforeEach(() => {
    routerMock = {
      createUrlTree: jest.fn((commands: string[]) => ({ commands } as unknown as UrlTree)),
      navigate: jest.fn().mockResolvedValue(true),
    };
    authMock = { isLoggedIn: jest.fn(), isAdmin: jest.fn() };
    keycloakMock = {
      isLoggedIn: jest.fn(),
      login: jest.fn().mockResolvedValue(undefined),
      hasAnyRole: jest.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerMock },
        { provide: AuthService, useValue: authMock },
        { provide: KeycloakService, useValue: keycloakMock },
      ],
    });
  });

  it('authGuard should allow logged in user and redirect otherwise', () => {
    authMock.isLoggedIn.mockReturnValue(true);
    expect(TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot))).toBe(true);

    authMock.isLoggedIn.mockReturnValue(false);
    TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/login']);
  });

  it('adminGuard should allow admin and redirect otherwise', () => {
    authMock.isAdmin.mockReturnValue(true);
    expect(TestBed.runInInjectionContext(() => adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot))).toBe(true);

    authMock.isAdmin.mockReturnValue(false);
    TestBed.runInInjectionContext(() => adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/dashboard']);
  });

  it('keycloakAuthGuard should redirect to keycloak login if not logged in', async () => {
    keycloakMock.isLoggedIn.mockReturnValue(false);
    const res = await TestBed.runInInjectionContext(() =>
      keycloakAuthGuard({ data: {} } as ActivatedRouteSnapshot, { url: '/ventas' } as RouterStateSnapshot)
    );
    expect(res).toBe(false);
    expect(keycloakMock.login).toHaveBeenCalled();
  });

  it('keycloakAuthGuard should allow when no roles required or user has role', async () => {
    keycloakMock.isLoggedIn.mockReturnValue(true);
    const noRoles = await TestBed.runInInjectionContext(() =>
      keycloakAuthGuard({ data: {} } as ActivatedRouteSnapshot, { url: '/dashboard' } as RouterStateSnapshot)
    );
    expect(noRoles).toBe(true);

    keycloakMock.hasAnyRole.mockReturnValue(true);
    const withRole = await TestBed.runInInjectionContext(() =>
      keycloakAuthGuard({ data: { roles: ['ADMIN'] } } as unknown as ActivatedRouteSnapshot, { url: '/usuarios' } as RouterStateSnapshot)
    );
    expect(withRole).toBe(true);
  });

  it('keycloakAuthGuard should redirect to /security-demo when role is missing', async () => {
    keycloakMock.isLoggedIn.mockReturnValue(true);
    keycloakMock.hasAnyRole.mockReturnValue(false);

    const res = await TestBed.runInInjectionContext(() =>
      keycloakAuthGuard({ data: { roles: ['ADMIN'] } } as unknown as ActivatedRouteSnapshot, { url: '/usuarios' } as RouterStateSnapshot)
    );
    expect(res).toBe(false);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/security-demo'], {
      queryParams: { denied: true, requiredRoles: 'ADMIN' },
    });
  });
});

import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { of, throwError, lastValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { KeycloakService } from '../services/keycloak.service';
import { AuthService } from '../services/auth.service';

describe('authInterceptor', () => {
  let keycloakMock: { isLoggedIn: jest.Mock; updateToken: jest.Mock; getToken: jest.Mock };
  let authMock: { getToken: jest.Mock };

  beforeEach(() => {
    keycloakMock = {
      isLoggedIn: jest.fn(),
      updateToken: jest.fn().mockResolvedValue(true),
      getToken: jest.fn(),
    };
    authMock = { getToken: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: KeycloakService, useValue: keycloakMock },
        { provide: AuthService, useValue: authMock },
      ],
    });
  });

  it('should attach Keycloak Bearer token when logged in', async () => {
    keycloakMock.isLoggedIn.mockReturnValue(true);
    keycloakMock.getToken.mockReturnValue('kc-jwt');
    const req = new HttpRequest('GET', '/api/dashboard');
    const next = jest.fn((r: HttpRequest<unknown>) => {
      expect(r.headers.get('Authorization')).toBe('Bearer kc-jwt');
      return of(new HttpResponse({ status: 200 }));
    });

    await lastValueFrom(TestBed.runInInjectionContext(() => authInterceptor(req, next)));
    expect(next).toHaveBeenCalled();
  });

  it('should handle 401 error from Keycloak request', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    keycloakMock.isLoggedIn.mockReturnValue(true);
    keycloakMock.getToken.mockReturnValue(null);
    const req = new HttpRequest('GET', '/api/dashboard');
    const next = jest.fn(() => throwError(() => new HttpErrorResponse({ status: 401 })));

    await expect(lastValueFrom(TestBed.runInInjectionContext(() => authInterceptor(req, next)))).rejects.toBeTruthy();
    warnSpy.mockRestore();
  });

  it('should fallback to local AuthService token or pass through without token', async () => {
    keycloakMock.isLoggedIn.mockReturnValue(false);
    authMock.getToken.mockReturnValue('local-jwt');

    const req = new HttpRequest('GET', '/api/clientes');
    const next = jest.fn((r: HttpRequest<unknown>) => {
      expect(r.headers.get('Authorization')).toBe('Bearer local-jwt');
      return of(new HttpResponse({ status: 200 }));
    });
    await lastValueFrom(TestBed.runInInjectionContext(() => authInterceptor(req, next)));

    authMock.getToken.mockReturnValue(null);
    const nextErr = jest.fn(() => throwError(() => new HttpErrorResponse({ status: 500 })));
    await expect(lastValueFrom(TestBed.runInInjectionContext(() => authInterceptor(req, nextErr)))).rejects.toBeTruthy();
  });
});

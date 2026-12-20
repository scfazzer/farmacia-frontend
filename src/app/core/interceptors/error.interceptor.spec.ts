import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { toast } from 'ngx-sonner';
import { errorInterceptor } from './error.interceptor';
import { AuthService } from '../services/auth.service';
import { KeycloakService } from '../services/keycloak.service';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authMock: { logout: jest.Mock };
  let kcMock: { isLoggedIn: jest.Mock };

  beforeEach(() => {
    authMock = { logout: jest.fn() };
    kcMock = { isLoggedIn: jest.fn().mockReturnValue(false) };
    jest.spyOn(toast, 'error').mockImplementation(() => '');

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authMock },
        { provide: KeycloakService, useValue: kcMock },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    jest.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/dashboard');
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  it('should logout and notify on 401 for non-login requests', () => {
    http.get('/api/medicamentos').subscribe({ error: () => {} });
    httpMock.expectOne('/api/medicamentos').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(toast.error).toHaveBeenCalledWith('Tu sesión ha expirado. Inicia sesión nuevamente.');
    expect(authMock.logout).toHaveBeenCalled();
  });

  it('should not logout on 401 from /auth/login', () => {
    http.post('/api/auth/login', {}).subscribe({ error: () => {} });
    httpMock.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(authMock.logout).not.toHaveBeenCalled();
  });

  it('should show permission toast on 403 and server error toast on 500', () => {
    http.get('/api/usuarios').subscribe({ error: () => {} });
    httpMock.expectOne('/api/usuarios').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(toast.error).toHaveBeenCalledWith('No tienes permisos para realizar esta acción.');

    http.get('/api/ventas').subscribe({ error: () => {} });
    httpMock.expectOne('/api/ventas').flush({ mensaje: 'Falla BD' }, { status: 500, statusText: 'Server Error' });
    expect(toast.error).toHaveBeenCalledWith('Falla BD');
  });
});

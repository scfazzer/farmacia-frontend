import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let routerMock: { navigate: jest.Mock };

  beforeEach(() => {
    localStorage.clear();
    routerMock = { navigate: jest.fn().mockResolvedValue(true) };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerMock },
      ],
    });

    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should start logged out when localStorage is empty', () => {
    expect(service.isLoggedIn()).toBe(false);
    expect(service.isAdmin()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(service.getToken()).toBeNull();
  });

  it('should login, store token/user and update signals', async () => {
    let done = false;
    service.login({ username: 'admin', password: 'secret' }).subscribe((res) => {
      expect(res.token).toBe('tok-123');
      done = true;
    });

    const req = httpMock.expectOne('http://localhost:8080/api/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush({
      token: 'tok-123',
      username: 'admin',
      nombreCompleto: 'Admin',
      rol: 'ADMIN',
      emitidoEn: '',
      expiraEn: '',
    });

    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(true);
    expect(service.isLoggedIn()).toBe(true);
    expect(service.isAdmin()).toBe(true);
    expect(service.getToken()).toBe('tok-123');
    expect(service.currentUser()?.username).toBe('admin');
  });

  it('should logout, clear storage and navigate to /login', () => {
    localStorage.setItem('fs_token', 'abc');
    localStorage.setItem('fs_user', JSON.stringify({ username: 'u', nombreCompleto: 'U', rol: 'EMPLEADO' }));

    service.logout();

    expect(localStorage.getItem('fs_token')).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('should handle invalid JSON in localStorage gracefully', () => {
    localStorage.setItem('fs_user', '{invalid-json');
    const freshService = TestBed.runInInjectionContext(() => new AuthService(TestBed.inject(HttpTestingController) as never, routerMock as never));
    expect(freshService.currentUser()).toBeNull();
  });
});

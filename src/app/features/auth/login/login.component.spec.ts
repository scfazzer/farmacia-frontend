import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../../core/services/auth.service';
import { KeycloakService } from '../../../core/services/keycloak.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authMock: { isLoggedIn: jest.Mock; login: jest.Mock };
  let routerMock: { navigate: jest.Mock };
  let keycloakMock: { isAuthenticated: jest.Mock; login: jest.Mock };

  beforeEach(async () => {
    authMock = { isLoggedIn: jest.fn().mockReturnValue(false), login: jest.fn() };
    routerMock = { navigate: jest.fn().mockResolvedValue(true) };
    keycloakMock = { isAuthenticated: jest.fn().mockReturnValue(false), login: jest.fn().mockResolvedValue(undefined) };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: authMock },
        { provide: KeycloakService, useValue: keycloakMock },
        { provide: Router, useValue: routerMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should redirect to /dashboard on init if already logged in', () => {
    authMock.isLoggedIn.mockReturnValue(true);
    component.ngOnInit();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should not submit when form is invalid', () => {
    component.onSubmit();
    expect(authMock.login).not.toHaveBeenCalled();
    expect(component.f['username'].invalid).toBe(true);
    expect(component.f['password'].touched).toBe(true);
  });

  it('keeps local access available if the Keycloak redirect fails', async () => {
    keycloakMock.login.mockRejectedValue(new Error('Network error'));
    await component.onSsoLogin();
    expect(keycloakMock.login).toHaveBeenCalledTimes(1);
    expect(component.ssoLoading()).toBe(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#login-sso-error').textContent).toContain('Keycloak');
    expect(fixture.nativeElement.querySelector('#login-local-error')).toBeNull();
  });

  it('should login and navigate on valid credentials', () => {
    authMock.login.mockReturnValue(of({ token: 't' }));
    component.form.setValue({ username: 'admin', password: 'password123' });
    component.onSubmit();
    expect(routerMock.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should show 401 error and generic error on failure', () => {
    authMock.login.mockReturnValue(throwError(() => ({ status: 401 })));
    component.form.setValue({ username: 'admin', password: 'password123' });
    component.onSubmit();
    expect(component.error()).toContain('incorrectos');

    authMock.login.mockReturnValue(throwError(() => ({ status: 500 })));
    component.onSubmit();
    expect(component.error()).toContain('conectar');
  });
});

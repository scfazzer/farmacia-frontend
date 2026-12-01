import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../../core/services/auth.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authMock: { isLoggedIn: jest.Mock; login: jest.Mock };
  let routerMock: { navigate: jest.Mock };

  beforeEach(async () => {
    authMock = { isLoggedIn: jest.fn().mockReturnValue(false), login: jest.fn() };
    routerMock = { navigate: jest.fn().mockResolvedValue(true) };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: authMock },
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

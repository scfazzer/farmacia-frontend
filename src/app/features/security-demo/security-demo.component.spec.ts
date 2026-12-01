import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { SecurityDemoComponent } from './security-demo.component';
import { KeycloakService } from '../../core/services/keycloak.service';
import { environment } from '../../../environments/environment';

describe('SecurityDemoComponent', () => {
  let component: SecurityDemoComponent;
  let fixture: ComponentFixture<SecurityDemoComponent>;
  let httpMock: HttpTestingController;
  let kcMock: {
    login: jest.Mock;
    logout: jest.Mock;
    updateToken: jest.Mock;
    isAuthenticated: ReturnType<typeof signal<boolean>>;
    currentUser: ReturnType<typeof signal<null>>;
    isAdmin: ReturnType<typeof signal<boolean>>;
    isEmpleado: ReturnType<typeof signal<boolean>>;
  };

  beforeEach(async () => {
    kcMock = {
      login: jest.fn().mockResolvedValue(undefined),
      logout: jest.fn().mockResolvedValue(undefined),
      updateToken: jest.fn(),
      isAuthenticated: signal(false),
      currentUser: signal(null),
      isAdmin: signal(false),
      isEmpleado: signal(false),
    };

    await TestBed.configureTestingModule({
      imports: [SecurityDemoComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KeycloakService, useValue: kcMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SecurityDemoComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  it('should call keycloak login and logout', () => {
    component.login();
    component.logout();
    expect(kcMock.login).toHaveBeenCalled();
    expect(kcMock.logout).toHaveBeenCalled();
  });

  it('should refreshToken and handle both true and false', async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    kcMock.updateToken.mockResolvedValue(true);
    await component.refreshToken();
    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('éxito'));

    kcMock.updateToken.mockResolvedValue(false);
    await component.refreshToken();
    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('No se pudo'));
    alertSpy.mockRestore();
  });

  it('should callEndpoint and handle success and error responses', () => {
    component.callEndpoint('public');
    const req1 = httpMock.expectOne(`${environment.apiUrl}/demo/public`);
    req1.flush({ status: 'SUCCESS' });
    expect(component.testStatus()).toBe(200);

    component.callEndpoint('admin');
    const req2 = httpMock.expectOne(`${environment.apiUrl}/demo/admin`);
    req2.flush({ error: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    expect(component.testStatus()).toBe(403);
    expect(component.errorMessage()).toContain('403');
  });
});

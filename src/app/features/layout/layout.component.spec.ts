import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { LayoutComponent } from './layout.component';
import { AuthService } from '../../core/services/auth.service';
import { KeycloakService } from '../../core/services/keycloak.service';

describe('LayoutComponent', () => {
  let component: LayoutComponent;
  let fixture: ComponentFixture<LayoutComponent>;
  let authMock: { currentUser: ReturnType<typeof signal>; isAdmin: ReturnType<typeof signal>; logout: jest.Mock };
  let kcMock: {
    isAuthenticated: ReturnType<typeof signal<boolean>>;
    currentUser: ReturnType<typeof signal<{ username: string; fullName?: string; roles: string[] } | null>>;
    isAdmin: ReturnType<typeof signal<boolean>>;
    isEmpleado: ReturnType<typeof signal<boolean>>;
    getUsername: jest.Mock;
    getFullName: jest.Mock;
    login: jest.Mock;
    logout: jest.Mock;
  };

  beforeEach(async () => {
    localStorage.clear();
    authMock = {
      currentUser: signal({ username: 'emp1', nombreCompleto: 'Empleado', rol: 'EMPLEADO' }),
      isAdmin: signal(false),
      logout: jest.fn(),
    };
    kcMock = {
      isAuthenticated: signal(false),
      currentUser: signal(null),
      isAdmin: signal(false),
      isEmpleado: signal(false),
      getUsername: jest.fn().mockReturnValue('kcuser'),
      getFullName: jest.fn().mockReturnValue('KC User'),
      login: jest.fn().mockResolvedValue(undefined),
      logout: jest.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [LayoutComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authMock },
        { provide: KeycloakService, useValue: kcMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LayoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should display local user and hide admin-only nav items for non-admin', () => {
    expect(component.displayUser()?.username).toBe('emp1');
    expect(component.visibleNavFlat().some((i) => i.route === '/usuarios')).toBe(false);
  });

  it('should display keycloak user and show admin nav items when keycloak admin', () => {
    kcMock.isAuthenticated.set(true);
    kcMock.currentUser.set({ username: 'admin', fullName: 'Admin', roles: ['ADMIN'] });
    kcMock.isAdmin.set(true);

    expect(component.isKeycloakUser()).toBe(true);
    expect(component.displayUser()?.rol).toBe('ADMIN');
    expect(component.visibleNavFlat().some((i) => i.route === '/usuarios')).toBe(true);
  });

  it('should toggle collapsed, closeMobile, handleLogout and handleLoginSSO', () => {
    component.toggleCollapsed();
    expect(component.collapsed()).toBe(true);

    component.mobileMenuOpen.set(true);
    component.closeMobile();
    expect(component.mobileMenuOpen()).toBe(false);

    component.handleLogout();
    expect(authMock.logout).toHaveBeenCalled();

    kcMock.isAuthenticated.set(true);
    component.handleLogout();
    expect(kcMock.logout).toHaveBeenCalled();

    component.handleLoginSSO();
    expect(kcMock.login).toHaveBeenCalled();
  });
});

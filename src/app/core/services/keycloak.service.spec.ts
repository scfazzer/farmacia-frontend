import { KeycloakService } from './keycloak.service';

const mockKeycloakInstance = {
  init: jest.fn(),
  login: jest.fn(),
  logout: jest.fn(),
  updateToken: jest.fn(),
  token: 'kc-token',
  authenticated: true,
  tokenParsed: {
    preferred_username: 'admin',
    email: 'admin@farmacia.com',
    name: 'Admin Farmacia',
    realm_access: { roles: ['admin'] },
    resource_access: { 'farmacia-frontend': { roles: ['empleado'] } },
  },
  onTokenExpired: undefined as (() => void) | undefined,
};

jest.mock('keycloak-js', () => {
  return jest.fn().mockImplementation(() => mockKeycloakInstance);
});

describe('KeycloakService', () => {
  let service: KeycloakService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockKeycloakInstance.token = 'kc-token';
    mockKeycloakInstance.authenticated = true;
    mockKeycloakInstance.tokenParsed = {
      preferred_username: 'admin',
      email: 'admin@farmacia.com',
      name: 'Admin Farmacia',
      realm_access: { roles: ['admin'] },
      resource_access: { 'farmacia-frontend': { roles: ['empleado'] } },
    };
    service = new KeycloakService();
  });

  it('should initialize successfully when authenticated', async () => {
    mockKeycloakInstance.init.mockResolvedValue(true);
    const result = await service.init();

    expect(result).toBe(true);
    expect(service.isInitialized()).toBe(true);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.currentUser()?.username).toBe('admin');
    expect(service.isAdmin()).toBe(true);
    expect(service.isEmpleado()).toBe(true);
  });

  it('should handle init failure gracefully', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockKeycloakInstance.init.mockRejectedValue(new Error('offline'));

    const result = await service.init();

    expect(result).toBe(false);
    expect(service.isInitialized()).toBe(true);
    expect(service.isAuthenticated()).toBe(false);
    warnSpy.mockRestore();
  });

  it('should call login and logout', async () => {
    mockKeycloakInstance.login.mockResolvedValue(undefined);
    mockKeycloakInstance.logout.mockResolvedValue(undefined);

    await service.login();
    expect(mockKeycloakInstance.login).toHaveBeenCalled();

    await service.logout();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.currentUser()).toBeNull();
    expect(mockKeycloakInstance.logout).toHaveBeenCalled();
  });

  it('should expose token, user info and role checks', () => {
    expect(service.getToken()).toBe('kc-token');
    expect(service.isLoggedIn()).toBe(true);
    expect(service.getUsername()).toBe('admin');
    expect(service.getUserEmail()).toBe('admin@farmacia.com');
    expect(service.getFullName()).toBe('Admin Farmacia');
    expect(service.hasRole('ROLE_ADMIN')).toBe(true);
    expect(service.hasAnyRole(['EMPLEADO', 'OTRO'])).toBe(true);
    expect(service.hasAnyRole(['OTRO'])).toBe(false);
  });

  it('should return empty/null values when tokenParsed is missing', () => {
    mockKeycloakInstance.token = '';
    mockKeycloakInstance.authenticated = false;
    mockKeycloakInstance.tokenParsed = undefined as never;

    expect(service.getToken()).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(service.getUsername()).toBeNull();
    expect(service.getUserEmail()).toBeNull();
    expect(service.getFullName()).toBeNull();
    expect(service.getRoles()).toEqual([]);
  });

  it('should updateToken when authenticated and handle failures', async () => {
    mockKeycloakInstance.updateToken.mockResolvedValue(true);
    expect(await service.updateToken(20)).toBe(true);

    mockKeycloakInstance.authenticated = false;
    expect(await service.updateToken(20)).toBe(false);

    mockKeycloakInstance.authenticated = true;
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockKeycloakInstance.updateToken.mockRejectedValue(new Error('expired'));
    expect(await service.updateToken(20)).toBe(false);
    errSpy.mockRestore();
  });

  it('should handle onTokenExpired callback', async () => {
    mockKeycloakInstance.init.mockResolvedValue(true);
    mockKeycloakInstance.updateToken.mockRejectedValue(new Error('fail'));
    mockKeycloakInstance.logout.mockResolvedValue(undefined);
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    await service.init();
    mockKeycloakInstance.onTokenExpired?.();
    await new Promise((r) => setTimeout(r, 0));

    expect(mockKeycloakInstance.updateToken).toHaveBeenCalledWith(30);
    errSpy.mockRestore();
  });
});

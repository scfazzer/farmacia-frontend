const mockKeycloak = jest.fn().mockImplementation(() => ({
  init: jest.fn().mockResolvedValue(false),
  login: jest.fn().mockResolvedValue(undefined),
  logout: jest.fn().mockResolvedValue(undefined),
  updateToken: jest.fn().mockResolvedValue(false),
  token: undefined,
  authenticated: false,
  tokenParsed: undefined,
}));

export default mockKeycloak;

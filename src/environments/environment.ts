export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080/api',
  keycloak: {
    enabled: true,
    url: 'http://localhost:8180',
    realm: 'farmacia-realm',
    clientId: 'farmacia-frontend'
  }
};

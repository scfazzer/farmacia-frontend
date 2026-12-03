export const environment = {
  production: true,
  apiUrl: 'https://ca-farmacia-backend.kindcoast-09c01e05.westus2.azurecontainerapps.io/api',
  keycloak: {
    enabled: false,
    url: 'http://localhost:8180',
    realm: 'farmacia-realm',
    clientId: 'farmacia-frontend'
  }
};

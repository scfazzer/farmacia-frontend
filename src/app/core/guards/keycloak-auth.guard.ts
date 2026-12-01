import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot } from '@angular/router';
import { KeycloakService } from '../services/keycloak.service';

/**
 * Guardián de rutas para validar autenticación y roles de Keycloak.
 * Si el usuario no está autenticado, lo redirige a Keycloak SSO con la URL actual como redirectUri.
 * Si la ruta define 'data: { roles: [...] }', valida que el usuario posea al menos uno de los roles.
 */
export const keycloakAuthGuard: CanActivateFn = async (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot
) => {
  const keycloakService = inject(KeycloakService);
  const router = inject(Router);

  // 1. Verificar si está autenticado
  if (!keycloakService.isLoggedIn()) {
    await keycloakService.login({
      redirectUri: window.location.origin + state.url
    });
    return false;
  }

  // 2. Verificar roles requeridos en route.data['roles']
  const requiredRoles = route.data['roles'] as string[] | undefined;
  if (!requiredRoles || requiredRoles.length === 0) {
    return true;
  }

  const hasAccess = keycloakService.hasAnyRole(requiredRoles);
  if (!hasAccess) {
    // Si no tiene el rol, redirige a dashboard o página de demostración
    await router.navigate(['/security-demo'], {
      queryParams: { denied: true, requiredRoles: requiredRoles.join(',') }
    });
    return false;
  }

  return true;
};

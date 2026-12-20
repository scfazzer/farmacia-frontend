import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { toast } from 'ngx-sonner';
import { AuthService } from '../services/auth.service';
import { KeycloakService } from '../services/keycloak.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const keycloakService = inject(KeycloakService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const isAuthEndpoint = req.url.includes('/auth/login');

      if (err.status === 0) {
        toast.error('No se pudo conectar con el servidor. Verifica tu conexión.');
      } else if (err.status === 401 && !isAuthEndpoint) {
        toast.error('Tu sesión ha expirado. Inicia sesión nuevamente.');
        if (!keycloakService.isLoggedIn() && router.url !== '/login') {
          authService.logout();
        }
      } else if (err.status === 403) {
        toast.error('No tienes permisos para realizar esta acción.');
      } else if (err.status >= 500) {
        toast.error(err.error?.mensaje || 'Error interno del servidor. Intenta nuevamente.');
      }

      return throwError(() => err);
    })
  );
};

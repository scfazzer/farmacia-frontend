import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, Observable, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { KeycloakService } from '../services/keycloak.service';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const keycloakService = inject(KeycloakService);
  const authService = inject(AuthService);

  // Si Keycloak está activo y autenticado, aseguramos que el token esté vigente (refresco preventivo de 20s)
  if (keycloakService.isLoggedIn()) {
    return from(keycloakService.updateToken(20)).pipe(
      switchMap(() => {
        const token = keycloakService.getToken();
        const headers = token
          ? req.headers.set('Authorization', `Bearer ${token}`)
          : req.headers;

        const clonedReq = req.clone({ headers });
        return next(clonedReq);
      }),
      catchError((err: HttpErrorResponse) => {
        if (err.status === 401) {
          console.warn('Sesión de Keycloak expirada o token no autorizado (401).');
        }
        return throwError(() => err);
      })
    );
  }

  // Fallback: Si no hay sesión de Keycloak, verificar si hay token local (login clásico)
  const localToken = authService.getToken();
  const authReq = localToken
    ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${localToken}`) })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      return throwError(() => err);
    })
  );
};

import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apiusuariolist,
  apiusuariocreate,
  apiusuarioupdate,
  apiusuariotoggleestado
} from '../../api/functions';

export interface UsuarioResponse { id: number; username: string; nombreCompleto: string; rol: string; activo: boolean; }
export interface UsuarioRequest { username: string; password?: string; nombreCompleto: string; rol: string; }

@Injectable({ providedIn: 'root' })
export class UsuarioService {
  constructor(private api: Api) {}

  listar(): Observable<UsuarioResponse[]> {
    return from(this.api.invoke(apiusuariolist)).pipe(map(r => r as UsuarioResponse[]));
  }
  crear(req: UsuarioRequest): Observable<UsuarioResponse> {
    return from(this.api.invoke(apiusuariocreate, { body: req })).pipe(map(r => r as UsuarioResponse));
  }
  actualizar(id: number, req: UsuarioRequest): Observable<UsuarioResponse> {
    return from(this.api.invoke(apiusuarioupdate, { id: String(id), body: req })).pipe(map(r => r as UsuarioResponse));
  }
  cambiarEstado(id: number, activo: boolean): Observable<UsuarioResponse> {
    return from(this.api.invoke(apiusuariotoggleestado, { id: String(id), activo: String(activo) })).pipe(
      map(r => r as UsuarioResponse)
    );
  }
}

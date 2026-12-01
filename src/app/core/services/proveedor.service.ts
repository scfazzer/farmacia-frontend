import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apiproveedorlist,
  apiproveedorcreate,
  apiproveedorupdate,
  apiproveedortoggleestado
} from '../../api/functions';

export interface ProveedorResponse {
  id: number; nombre: string; ruc: string; direccion: string;
  telefono: string; email: string; activo: boolean;
}
export interface ProveedorRequest { nombre: string; ruc: string; direccion: string; telefono: string; email: string; }

@Injectable({ providedIn: 'root' })
export class ProveedorService {
  constructor(private api: Api) {}

  listar(): Observable<ProveedorResponse[]> {
    return from(this.api.invoke(apiproveedorlist)).pipe(map(r => r as ProveedorResponse[]));
  }
  crear(req: ProveedorRequest): Observable<ProveedorResponse> {
    return from(this.api.invoke(apiproveedorcreate, { body: req })).pipe(map(r => r as ProveedorResponse));
  }
  actualizar(id: number, req: ProveedorRequest): Observable<ProveedorResponse> {
    return from(this.api.invoke(apiproveedorupdate, { id: String(id), body: req })).pipe(map(r => r as ProveedorResponse));
  }
  cambiarEstado(id: number, activo: boolean): Observable<ProveedorResponse> {
    return from(this.api.invoke(apiproveedortoggleestado, { id: String(id), activo: String(activo) })).pipe(
      map(r => r as ProveedorResponse)
    );
  }
}

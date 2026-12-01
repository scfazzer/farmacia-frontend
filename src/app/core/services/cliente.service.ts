import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apiclientelist,
  apiclientesearch,
  apiclientegetbydni,
  apiclientecreate,
  apiclienteupdate,
  apiclientetoggleestado
} from '../../api/functions';

export interface ClienteResponse {
  id: number; nombre: string; dni: string; telefono: string;
  email: string; direccion: string; fechaNacimiento: string; activo: boolean;
}
export interface ClienteRequest {
  nombre: string; dni: string; telefono: string;
  email: string; direccion: string; fechaNacimiento: string;
}

@Injectable({ providedIn: 'root' })
export class ClienteService {
  constructor(private api: Api) {}

  listar(): Observable<ClienteResponse[]> {
    return from(this.api.invoke(apiclientelist)).pipe(map(r => r as ClienteResponse[]));
  }
  buscar(nombre: string): Observable<ClienteResponse[]> {
    return from(this.api.invoke(apiclientesearch, { nombre })).pipe(map(r => r as ClienteResponse[]));
  }
  buscarPorDni(dni: string): Observable<ClienteResponse> {
    return from(this.api.invoke(apiclientegetbydni, { dni })).pipe(map(r => r as ClienteResponse));
  }
  crear(req: ClienteRequest): Observable<ClienteResponse> {
    return from(this.api.invoke(apiclientecreate, { body: req })).pipe(map(r => r as ClienteResponse));
  }
  actualizar(id: number, req: ClienteRequest): Observable<ClienteResponse> {
    return from(this.api.invoke(apiclienteupdate, { id: String(id), body: req })).pipe(map(r => r as ClienteResponse));
  }
  cambiarEstado(id: number, activo: boolean): Observable<ClienteResponse> {
    return from(this.api.invoke(apiclientetoggleestado, { id: String(id), activo: String(activo) })).pipe(
      map(r => r as ClienteResponse)
    );
  }
}

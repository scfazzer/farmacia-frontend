import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apicategorialist,
  apicategoriacreate,
  apicategoriaupdate,
  apicategoriadelete
} from '../../api/functions';

export interface CategoriaResponse { id: number; nombre: string; descripcion: string; }
export interface CategoriaRequest { nombre: string; descripcion: string; }

@Injectable({ providedIn: 'root' })
export class CategoriaService {
  constructor(private api: Api) {}

  listar(): Observable<CategoriaResponse[]> {
    return from(this.api.invoke(apicategorialist)).pipe(map(r => r as CategoriaResponse[]));
  }
  crear(req: CategoriaRequest): Observable<CategoriaResponse> {
    return from(this.api.invoke(apicategoriacreate, { body: req })).pipe(map(r => r as CategoriaResponse));
  }
  actualizar(id: number, req: CategoriaRequest): Observable<CategoriaResponse> {
    return from(this.api.invoke(apicategoriaupdate, { id: String(id), body: req })).pipe(map(r => r as CategoriaResponse));
  }
  eliminar(id: number): Observable<any> {
    return from(this.api.invoke(apicategoriadelete, { id: String(id) }));
  }
}

import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apimedicamentolist,
  apimedicamentosearch,
  apimedicamentostockbajo,
  apimedicamentoporvencer,
  apimedicamentocreate,
  apimedicamentoupdate,
  apimedicamentodesactivar
} from '../../api/functions';

export const DIAS_ALERTA_VENCIMIENTO = 60;

export interface MedicamentoResponse {
  imagenUrl?: string | null;
  id: number; nombre: string; principioActivo: string;
  presentacion: string; concentracion: string;
  precioVenta: number; precioCompra: number;
  stock: number; stockMinimo: number; stockBajo: boolean;
  fechaVencimiento: string; requiereReceta: boolean; activo: boolean;
  categoriaId: number; categoriaNombre: string;
  proveedorId: number; proveedorNombre: string;
}

export interface PageResponse<T> {
  contenido: T[]; paginaActual: number; totalPaginas: number;
  totalElementos: number; tamanioPagina: number; esUltimaPagina: boolean;
}

export interface MedicamentoRequest {
  imagenUrl?: string;
  nombre: string; principioActivo: string; presentacion: string;
  concentracion: string; precioVenta: number; precioCompra: number;
  stock: number; stockMinimo: number; fechaVencimiento: string;
  requiereReceta: boolean; categoriaId: number; proveedorId: number;
}

@Injectable({ providedIn: 'root' })
export class MedicamentoService {
  constructor(private api: Api) {}

  listar(pagina = 0, tamanio = 10): Observable<PageResponse<MedicamentoResponse>> {
    return from(this.api.invoke(apimedicamentolist, { pagina: String(pagina), tamanio: String(tamanio) })).pipe(
      map(r => r as PageResponse<MedicamentoResponse>)
    );
  }
  buscar(
    q?: string,
    pagina = 0,
    tamanio = 10,
    filtros: { categoriaId?: number; proveedorId?: number; requiereReceta?: boolean } = {},
  ): Observable<PageResponse<MedicamentoResponse>> {
    const { categoriaId, proveedorId, requiereReceta } = filtros;
    return from(this.api.invoke(apimedicamentosearch, {
      q,
      categoriaId: categoriaId === undefined ? undefined : String(categoriaId),
      proveedorId: proveedorId === undefined ? undefined : String(proveedorId),
      requiereReceta: requiereReceta === undefined ? undefined : String(requiereReceta),
      pagina: String(pagina),
      tamanio: String(tamanio),
    })).pipe(
      map(r => r as PageResponse<MedicamentoResponse>)
    );
  }
  stockBajo(): Observable<MedicamentoResponse[]> {
    return from(this.api.invoke(apimedicamentostockbajo)).pipe(map(r => r as MedicamentoResponse[]));
  }
  porVencer(dias = 30): Observable<MedicamentoResponse[]> {
    return from(this.api.invoke(apimedicamentoporvencer, { dias: String(dias) })).pipe(
      map(r => r as MedicamentoResponse[])
    );
  }
  crear(req: MedicamentoRequest): Observable<MedicamentoResponse> {
    return from(this.api.invoke(apimedicamentocreate, { body: req })).pipe(map(r => r as MedicamentoResponse));
  }
  actualizar(id: number, req: MedicamentoRequest): Observable<MedicamentoResponse> {
    return from(this.api.invoke(apimedicamentoupdate, { id: String(id), body: req })).pipe(map(r => r as MedicamentoResponse));
  }
  desactivar(id: number): Observable<any> {
    return from(this.api.invoke(apimedicamentodesactivar, { id: String(id) }));
  }
}

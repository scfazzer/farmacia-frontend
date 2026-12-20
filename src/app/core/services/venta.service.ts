import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apiventalist,
  apiventagetbyid,
  apiventaregistrar,
  apiventaanular
} from '../../api/functions';

export interface DetalleVentaResponse {
  medicamentoImagenUrl?: string | null;
  id: number; medicamentoId: number; medicamentoNombre: string;
  medicamentoPresentacion: string; cantidad: number;
  precioUnitario: number; subtotal: number;
}
export interface VentaResponse {
  id: number; clienteId: number; clienteNombre: string; clienteDni: string;
  totalVenta: number; estado: string; observacion: string;
  usuarioId: number; usuarioNombre: string; fechaVenta: string;
  detalles: DetalleVentaResponse[];
}
export interface VentaRequest {
  clienteId?: number; observacion?: string;
  detalles: { medicamentoId: number; cantidad: number; }[];
}

@Injectable({ providedIn: 'root' })
export class VentaService {
  constructor(private api: Api) {}

  listar(): Observable<VentaResponse[]> {
    return from(this.api.invoke(apiventalist)).pipe(map(r => r as VentaResponse[]));
  }
  obtener(id: number): Observable<VentaResponse> {
    return from(this.api.invoke(apiventagetbyid, { id: String(id) })).pipe(map(r => r as VentaResponse));
  }
  registrar(req: VentaRequest): Observable<VentaResponse> {
    return from(this.api.invoke(apiventaregistrar, { body: req })).pipe(map(r => r as VentaResponse));
  }
  anular(id: number): Observable<VentaResponse> {
    return from(this.api.invoke(apiventaanular, { id: String(id) })).pipe(map(r => r as VentaResponse));
  }
}

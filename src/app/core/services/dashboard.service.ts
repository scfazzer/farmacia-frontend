import { Injectable } from '@angular/core';
import { from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Api } from '../../api/api';
import {
  apidashboardresumen,
  apimedicamentostockbajo,
  apimedicamentoporvencer
} from '../../api/functions';
import { DashboardData, MedicamentoResponse } from '../models/dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  constructor(private api: Api) {}

  getResumen(): Observable<DashboardData> {
    return from(this.api.invoke(apidashboardresumen)).pipe(map(r => r as DashboardData));
  }

  getStockBajo(): Observable<MedicamentoResponse[]> {
    return from(this.api.invoke(apimedicamentostockbajo)).pipe(map(r => r as MedicamentoResponse[]));
  }

  getPorVencer(dias: number = 30): Observable<MedicamentoResponse[]> {
    return from(this.api.invoke(apimedicamentoporvencer, { dias: String(dias) })).pipe(
      map(r => r as MedicamentoResponse[])
    );
  }
}

import { Injectable, inject, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';
import { CategoriaService, CategoriaResponse } from './categoria.service';
import { ProveedorService, ProveedorResponse } from './proveedor.service';
import { ClienteService, ClienteResponse } from './cliente.service';

@Injectable({ providedIn: 'root' })
export class CatalogoCacheService {
  private readonly catSvc = inject(CategoriaService);
  private readonly provSvc = inject(ProveedorService);
  private readonly cliSvc = inject(ClienteService);

  private readonly _categorias = signal<CategoriaResponse[] | null>(null);
  private readonly _proveedores = signal<ProveedorResponse[] | null>(null);
  private readonly _clientes = signal<ClienteResponse[] | null>(null);

  getCategorias(force = false): Observable<CategoriaResponse[]> {
    const cached = this._categorias();
    if (!force && cached !== null) return of(cached);
    return this.catSvc.listar().pipe(
      tap(list => this._categorias.set(list))
    );
  }

  getProveedores(force = false): Observable<ProveedorResponse[]> {
    const cached = this._proveedores();
    if (!force && cached !== null) return of(cached);
    return this.provSvc.listar().pipe(
      tap(list => this._proveedores.set(list))
    );
  }

  getClientes(force = false): Observable<ClienteResponse[]> {
    const cached = this._clientes();
    if (!force && cached !== null) return of(cached);
    return this.cliSvc.listar().pipe(
      tap(list => this._clientes.set(list))
    );
  }

  invalidarCategorias(): void { this._categorias.set(null); }
  invalidarProveedores(): void { this._proveedores.set(null); }
  invalidarClientes(): void { this._clientes.set(null); }

  invalidarTodo(): void {
    this._categorias.set(null);
    this._proveedores.set(null);
    this._clientes.set(null);
  }
}

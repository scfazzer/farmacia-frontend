import { Component, DestroyRef, inject, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { toast } from 'ngx-sonner';
import { MedicamentoService, MedicamentoResponse, MedicamentoRequest } from '../../core/services/medicamento.service';
import { CategoriaService, CategoriaResponse } from '../../core/services/categoria.service';
import { ProveedorService, ProveedorResponse } from '../../core/services/proveedor.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { debounceTime, Subject, Subscription } from 'rxjs';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';

export type MedSortKey = 'nombre' | 'stock' | 'precioVenta' | 'fechaVencimiento';

@Component({
  selector: 'app-medicamentos',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, CurrencyPipe, DatePipe, NavIconComponent, A11yModule],
  templateUrl: './medicamentos.component.html',
  styleUrls: ['./medicamentos.component.css']
})
export class MedicamentosComponent implements OnInit {
  items       = signal<MedicamentoResponse[]>([]);
  categorias  = signal<CategoriaResponse[]>([]);
  proveedores = signal<ProveedorResponse[]>([]);
  loading = signal(true); saving = signal(false);
  showModal = signal(false); showConfirm = signal(false);
  editingId = signal<number|null>(null); deletingId = signal<number|null>(null);
  error = signal(''); success = signal('');
  pagina = signal(0); total = signal(0); totalPag = signal(0);
  tamanio = 10; searchTerm = signal('');
  categoriaFiltro = signal('');
  proveedorFiltro = signal('');
  recetaFiltro = signal('');
  sortKey = signal<MedSortKey | null>(null);
  sortDir = signal<'asc' | 'desc'>('asc');
  private readonly allItemsForSort = signal<MedicamentoResponse[] | null>(null);

  private sortList(list: MedicamentoResponse[], key: MedSortKey, dir: 1 | -1): MedicamentoResponse[] {
    return [...list].sort((a, b) => {
      if (key === 'nombre') return a.nombre.localeCompare(b.nombre) * dir;
      if (key === 'stock') return (a.stock - b.stock) * dir;
      if (key === 'precioVenta') return (a.precioVenta - b.precioVenta) * dir;
      const ta = a.fechaVencimiento ? new Date(a.fechaVencimiento).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.fechaVencimiento ? new Date(b.fechaVencimiento).getTime() : Number.MAX_SAFE_INTEGER;
      return (ta - tb) * dir;
    });
  }

  sortedItems = computed(() => {
    const key = this.sortKey();
    const full = this.allItemsForSort();
    if (key && full) {
      const dir = this.sortDir() === 'asc' ? 1 : -1;
      const ordered = this.sortList(full, key, dir);
      const start = this.pagina() * this.tamanio;
      return ordered.slice(start, start + this.tamanio);
    }
    const list = this.items();
    if (!key) return list;
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    return this.sortList(list, key, dir);
  });

  toggleSort(key: MedSortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    }
    this.pagina.set(0);
    // Solo pedimos la lista completa cuando el servidor tiene más registros que los ya cargados
    if (this.totalPag() > 1 && this.total() > this.items().length && !this.allItemsForSort()) {
      this.cargar(this.searchTerm());
    }
  }

  exportCsv(): void {
    const key = this.sortKey();
    const full = this.allItemsForSort();
    const rows = key && full
      ? this.sortList(full, key, this.sortDir() === 'asc' ? 1 : -1)
      : this.sortedItems();
    if (rows.length === 0) {
      toast.info('No hay medicamentos para exportar');
      return;
    }
    const headers = ['Nombre', 'Principio Activo', 'Presentacion', 'Categoria', 'Stock', 'Stock Minimo', 'Precio Venta', 'Vencimiento', 'Estado'];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...rows.map(m => [
        escape(m.nombre),
        escape(m.principioActivo),
        escape(m.presentacion),
        escape(m.categoriaNombre),
        m.stock,
        m.stockMinimo,
        m.precioVenta.toFixed(2),
        escape(m.fechaVencimiento || ''),
        m.activo ? 'Activo' : 'Inactivo'
      ].join(','))
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventario-medicamentos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exportados ${rows.length} medicamento(s) a CSV`);
  }
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly cache = inject(CatalogoCacheService);
  private readonly search$ = new Subject<void>();
  private carga?: Subscription;
  form!: FormGroup;

  constructor(private svc: MedicamentoService, private catSvc: CategoriaService,
              private provSvc: ProveedorService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', [Validators.required]],
      principioActivo: ['', Validators.required],
      presentacion: [''], concentracion: [''],
      precioVenta: [null, [Validators.required, Validators.min(0.01)]],
      precioCompra: [null, Validators.min(0)],
      stock: [0, [Validators.required, Validators.min(0)]],
      stockMinimo: [5, Validators.min(0)],
      fechaVencimiento: [''], requiereReceta: [false],
      categoriaId: [null, Validators.required],
      proveedorId: [null, Validators.required]
    });
    const initialQ = this.route?.snapshot.queryParamMap.get('q')?.trim() || '';
    if (initialQ) {
      this.searchTerm.set(initialQ);
    }
    this.cargar();
    this.cache.getCategorias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(c => this.categorias.set(c));
    this.cache.getProveedores().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => this.proveedores.set(p));
    this.search$.pipe(debounceTime(350), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.aplicarFiltros());
  }

  cargar(q = this.searchTerm()): void {
    this.carga?.unsubscribe();
    this.loading.set(true);
    const categoria = this.categoriaFiltro();
    const proveedor = this.proveedorFiltro();
    const receta = this.recetaFiltro();
    const sortActive = !!this.sortKey();
    const fetchPage = sortActive ? 0 : this.pagina();
    const fetchSize = sortActive ? 1000 : this.tamanio;
    const obs = q || categoria || proveedor || receta
      ? this.svc.buscar(q || undefined, fetchPage, fetchSize, {
          categoriaId: categoria ? Number(categoria) : undefined,
          proveedorId: proveedor ? Number(proveedor) : undefined,
          requiereReceta: receta ? receta === 'true' : undefined,
        })
      : this.svc.listar(fetchPage, fetchSize);
    this.carga = obs.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if (sortActive) {
          this.allItemsForSort.set(r.contenido);
          this.items.set(r.contenido);
          this.total.set(r.contenido.length);
          this.totalPag.set(Math.max(1, Math.ceil(r.contenido.length / this.tamanio)));
        } else {
          this.allItemsForSort.set(null);
          this.items.set(r.contenido);
          this.total.set(r.totalElementos);
          this.totalPag.set(r.totalPaginas);
        }
        this.loading.set(false);
      },
      error: () => { this.error.set('Error al cargar.'); this.loading.set(false); }
    });
  }

  onSearch(e: Event): void {
    this.searchTerm.set((e.target as HTMLInputElement).value);
    this.search$.next();
  }

  aplicarFiltros(): void {
    this.pagina.set(0);
    this.cargar();
  }
  openCreate(): void { this.editingId.set(null); this.form.reset({ stock: 0, stockMinimo: 5, requiereReceta: false }); this.error.set(''); this.showModal.set(true); }
  openEdit(m: MedicamentoResponse): void { this.editingId.set(m.id); this.form.patchValue({ ...m }); this.error.set(''); this.showModal.set(true); }
  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const isEdit = !!this.editingId();
    const obs = isEdit ? this.svc.actualizar(this.editingId()!, this.form.value) : this.svc.crear(this.form.value);
    obs.subscribe({
      next: () => {
        this.saving.set(false);
        this.showModal.set(false);
        toast.success(isEdit ? 'Medicamento actualizado' : 'Medicamento creado');
        this.cargar(this.searchTerm());
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar.';
        this.error.set(msg);
        toast.error(msg);
      }
    });
  }

  confirmDelete(id: number): void { this.deletingId.set(id); this.showConfirm.set(true); }
  cancelDelete(): void { this.showConfirm.set(false); }
  doDelete(): void {
    this.svc.desactivar(this.deletingId()!).subscribe({
      next: () => {
        this.showConfirm.set(false);
        toast.success('Medicamento desactivado');
        this.cargar(this.searchTerm());
      },
      error: () => toast.error('No se pudo desactivar el medicamento.')
    });
  }

  ir(p: number): void {
    if (p < 0 || p >= this.totalPag()) return;
    this.pagina.set(p);
    // Cuando hay ordenamiento global en memoria, no hace falta volver a consultar al backend
    if (this.sortKey() && this.allItemsForSort()) return;
    this.cargar(this.searchTerm());
  }
  pages(): number[] { return Array.from({ length: Math.min(this.totalPag(), 7) }, (_, i) => i); }
  stockPct(m: MedicamentoResponse): number { if (!m.stockMinimo) return 100; return Math.min(100, Math.round((m.stock / (m.stockMinimo * 4)) * 100)); }
  stockClass(m: MedicamentoResponse): string { const p = this.stockPct(m); return p <= 25 ? 'danger' : p <= 50 ? 'warn' : 'ok'; }
  diasVencer(f: string): number { return Math.ceil((new Date(f).getTime() - Date.now()) / 86400000); }
  esVencido(f?: string): boolean { return !!f && this.diasVencer(f) < 0; }
  get f() { return this.form.controls; }
}

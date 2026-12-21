import { Component, DestroyRef, ElementRef, inject, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, formatDate } from '@angular/common';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { MedicamentoMiniaturaComponent } from '../../shared/components/medicamento-miniatura/medicamento-miniatura.component';
import { Archive, CalendarClock, Download, FileText, LucideAngularModule, Package, Pencil, Plus, Search, TriangleAlert, X } from 'lucide-angular';
import { toast } from 'ngx-sonner';
import { DIAS_ALERTA_VENCIMIENTO, MedicamentoService, MedicamentoResponse } from '../../core/services/medicamento.service';
import { CategoriaService, CategoriaResponse } from '../../core/services/categoria.service';
import { ProveedorService, ProveedorResponse } from '../../core/services/proveedor.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { catchError, debounceTime, forkJoin, map, of, Subject, Subscription } from 'rxjs';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';

export type MedSortKey = 'nombre' | 'stock' | 'precioVenta' | 'fechaVencimiento';
type VistaInventario = 'todos' | 'stock-bajo' | 'por-vencer';

const STOCK_FORMAT = /^\d{1,5}$/;
const PRICE_FORMAT = /^\d{1,5}(?:\.\d{1,2})?$/;

@Component({
  selector: 'app-medicamentos',
  standalone: true,
  imports: [MedicamentoMiniaturaComponent, CommonModule, ReactiveFormsModule, NavIconComponent, A11yModule, LucideAngularModule],
  templateUrl: './medicamentos.component.html',
  styleUrls: ['./medicamentos.component.css']
})
export class MedicamentosComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  get today(): string {
    return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
  }
  readonly Archive = Archive;
  readonly Download = Download;
  readonly FileText = FileText;
  readonly Pencil = Pencil;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly TriangleAlert = TriangleAlert;
  readonly X = X;
  readonly vistas = [
    { id: 'todos', nombre: 'Catálogo activo', detalle: 'Todos los medicamentos', icono: Package },
    { id: 'stock-bajo', nombre: 'Stock bajo', detalle: 'En el mínimo o por debajo', icono: TriangleAlert },
    { id: 'por-vencer', nombre: 'Por vencer', detalle: `Próximos ${DIAS_ALERTA_VENCIMIENTO} días`, icono: CalendarClock },
  ] as const;
  readonly vista = signal<VistaInventario>('todos');
  readonly indicadores = signal<Record<VistaInventario, number | null> | null>(null);
  readonly sortableColumns: readonly { key: MedSortKey; label: string }[] = [
    { key: 'nombre', label: 'Medicamento' },
    { key: 'stock', label: 'Existencias' },
    { key: 'precioVenta', label: 'Precio de venta' },
    { key: 'fechaVencimiento', label: 'Vencimiento' },
  ];
  items       = signal<MedicamentoResponse[]>([]);
  categorias  = signal<CategoriaResponse[]>([]);
  proveedores = signal<ProveedorResponse[]>([]);
  loading = signal(true); saving = signal(false);
  showModal = signal(false); showConfirm = signal(false);
  editingId = signal<number|null>(null); deletingId = signal<number|null>(null);
  error = signal('');
  loadError = signal(false);
  deactivating = signal(false);
  pagina = signal(0); total = signal(0); totalPag = signal(0);
  tamanio = 10; searchTerm = signal('');
  categoriaFiltro = signal('');
  proveedorFiltro = signal('');
  recetaFiltro = signal('');
  hasFilters = computed(() => this.vista() !== 'todos' || !!(this.searchTerm().trim() || this.categoriaFiltro() || this.proveedorFiltro() || this.recetaFiltro()));
  medicamentoPorDesactivar = computed(() => this.items().find(m => m.id === this.deletingId()));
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
    if (full) {
      const dir = this.sortDir() === 'asc' ? 1 : -1;
      const ordered = key ? this.sortList(full, key, dir) : full;
      const start = this.pagina() * this.tamanio;
      return ordered.slice(start, start + this.tamanio);
    }
    const list = this.items();
    if (!key) return list;
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    return this.sortList(list, key, dir);
  });

  toggleSort(key: MedSortKey): void {
    const direction = this.sortKey() === key && this.sortDir() === 'asc' ? 'desc' : 'asc';
    this.applySort(key, direction);
  }

  changeSort(value: string): void {
    const [key, direction] = value.split(':');
    const column = this.sortableColumns.find(column => column.key === key);
    this.applySort(column?.key ?? null, direction === 'desc' ? 'desc' : 'asc');
  }

  private applySort(key: MedSortKey | null, direction: 'asc' | 'desc'): void {
    const wasOnFirstPage = this.pagina() === 0;
    this.sortKey.set(key);
    this.sortDir.set(direction);
    this.pagina.set(0);
    if (this.vista() !== 'todos' && this.allItemsForSort()) return;
    if (!key || this.loading() || (!this.allItemsForSort() &&
      (!wasOnFirstPage || (this.totalPag() > 1 && this.total() > this.items().length)))) {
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
  private readonly router = inject(Router, { optional: true });
  private readonly cache = inject(CatalogoCacheService);
  private readonly search$ = new Subject<void>();
  private carga?: Subscription;
  private cargaIndicadores?: Subscription;
  form!: FormGroup;

  constructor(private svc: MedicamentoService, private catSvc: CategoriaService,
              private provSvc: ProveedorService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', [Validators.required, Validators.maxLength(200)]],
      principioActivo: ['', [Validators.required, Validators.maxLength(150)]],
      presentacion: ['', Validators.maxLength(100)],
      concentracion: ['', Validators.maxLength(50)],
      imagenUrl: ['', [Validators.maxLength(2048), Validators.pattern(/^https:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i)]],
      precioVenta: [null, [Validators.required, Validators.min(0.01), Validators.pattern(PRICE_FORMAT)]],
      precioCompra: [null, Validators.pattern(PRICE_FORMAT)],
      stock: [0, [Validators.required, Validators.pattern(STOCK_FORMAT)]],
      stockMinimo: [5, Validators.pattern(STOCK_FORMAT)],
      fechaVencimiento: ['', (control: AbstractControl) => control.value && control.value < this.today
        ? { vencida: true } : null],
      requiereReceta: [false],
      categoriaId: [null, Validators.required],
      proveedorId: [null, Validators.required]
    });
    const initialQ = this.route?.snapshot.queryParamMap.get('q')?.trim() || '';
    if (initialQ) {
      this.searchTerm.set(initialQ);
    }
    const initialCategory = this.route?.snapshot.queryParamMap.get('categoriaId') ?? '';
    if (/^[1-9]\d*$/.test(initialCategory) && Number.isSafeInteger(Number(initialCategory))) {
      this.categoriaFiltro.set(initialCategory);
    }
    const vistaInicial = this.route?.snapshot.queryParamMap.get('vista');
    if (vistaInicial === 'stock-bajo' || vistaInicial === 'por-vencer') this.vista.set(vistaInicial);
    this.cargar();
    this.cargarIndicadores();
    this.route?.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const vista = params.get('vista');
      this.seleccionarVista(vista === 'stock-bajo' || vista === 'por-vencer' ? vista : 'todos', false);
    });
    this.cache.getCategorias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(c => this.categorias.set(c));
    this.cache.getProveedores().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => this.proveedores.set(p));
    this.search$.pipe(debounceTime(350), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.aplicarFiltros());
  }

  cargar(q = this.searchTerm()): void {
    this.carga?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(false);
    q = q.trim();
    const categoria = this.categoriaFiltro();
    const proveedor = this.proveedorFiltro();
    const receta = this.recetaFiltro();
    const vista = this.vista();
    if (vista !== 'todos') {
      const alertas = vista === 'stock-bajo' ? this.svc.stockBajo() : this.svc.porVencer(DIAS_ALERTA_VENCIMIENTO);
      this.carga = alertas.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: medicamentos => {
          const texto = q.toLocaleLowerCase('es-PE');
          const filtrados = medicamentos.filter(m =>
            (!texto || m.nombre.toLocaleLowerCase('es-PE').includes(texto) ||
              (m.principioActivo ?? '').toLocaleLowerCase('es-PE').includes(texto)) &&
            (!categoria || m.categoriaId === Number(categoria)) &&
            (!proveedor || m.proveedorId === Number(proveedor)) &&
            (!receta || m.requiereReceta === (receta === 'true'))
          );
          const ordenados = this.sortList(filtrados, vista === 'stock-bajo' ? 'stock' : 'fechaVencimiento', 1);
          const paginas = Math.ceil(ordenados.length / this.tamanio);
          this.pagina.update(pagina => Math.min(pagina, Math.max(0, paginas - 1)));
          this.allItemsForSort.set(ordenados);
          this.items.set(ordenados);
          this.total.set(ordenados.length);
          this.totalPag.set(paginas);
          this.loading.set(false);
        },
        error: () => { this.loadError.set(true); this.loading.set(false); }
      });
      return;
    }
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
      error: () => { this.loadError.set(true); this.loading.set(false); }
    });
  }

  cargarIndicadores(): void {
    this.cargaIndicadores?.unsubscribe();
    this.cargaIndicadores = forkJoin({
      todos: this.svc.listar(0, 1).pipe(map(pagina => pagina.totalElementos), catchError(() => of(null))),
      'stock-bajo': this.svc.stockBajo().pipe(map(items => items.length), catchError(() => of(null))),
      'por-vencer': this.svc.porVencer(DIAS_ALERTA_VENCIMIENTO).pipe(map(items => items.length), catchError(() => of(null))),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(indicadores => this.indicadores.set(indicadores));
  }

  seleccionarVista(vista: VistaInventario, actualizarUrl = true): void {
    if (vista === this.vista()) return;
    this.vista.set(vista);
    this.aplicarFiltros();
    if (actualizarUrl) this.actualizarVistaUrl(vista);
  }

  private actualizarVistaUrl(vista: VistaInventario, limpiar = false): void {
    if (!this.route || !this.router) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        vista: vista === 'todos' ? null : vista,
        ...(limpiar ? { q: null, categoriaId: null } : {}),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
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

  clearFilters(): void {
    this.searchTerm.set('');
    this.categoriaFiltro.set('');
    this.proveedorFiltro.set('');
    this.recetaFiltro.set('');
    this.vista.set('todos');
    this.aplicarFiltros();
    this.actualizarVistaUrl('todos', true);
  }

  openCreate(): void { this.editingId.set(null); this.form.reset({ stock: 0, stockMinimo: 5, requiereReceta: false }); this.error.set(''); this.showModal.set(true); }
  openEdit(m: MedicamentoResponse): void {
    this.editingId.set(m.id);
    this.form.reset({ ...m, fechaVencimiento: m.fechaVencimiento?.slice(0, 10) });
    this.error.set('');
    this.showModal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) this.showModal.set(false);
  }

  save(): void {
    if (this.saving()) return;
    this.error.set('');
    const badInput = Array.from(this.host.nativeElement.querySelectorAll<HTMLInputElement>(
      'input[type="number"][formControlName], input[type="date"][formControlName]'
    )).find(input => input.validity.badInput);
    if (badInput) {
      badInput.reportValidity();
      return;
    }
    this.f['fechaVencimiento'].updateValueAndValidity();
    for (const field of ['nombre', 'principioActivo', 'presentacion', 'concentracion', 'imagenUrl']) {
      const control = this.f[field];
      if (typeof control.value === 'string') control.setValue(control.value.trim());
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const fields = this.host.nativeElement.querySelectorAll<HTMLElement>('[formControlName]');
      const firstInvalid = Array.from(fields).find(field => this.f[field.getAttribute('formControlName')!]?.invalid);
      firstInvalid?.focus();
      if (firstInvalid instanceof HTMLInputElement && firstInvalid.type === 'number') firstInvalid.reportValidity();
      if (this.f['fechaVencimiento'].hasError('vencida')) {
        this.error.set('La fecha de vencimiento no puede ser en el pasado.');
      }
      return;
    }
    this.saving.set(true);
    const isEdit = !!this.editingId();
    const value = this.form.value;
    const datos = {
      ...value,
      imagenUrl: value.imagenUrl ?? '',
      stockMinimo: value.stockMinimo ?? 5,
    };
    const obs = isEdit ? this.svc.actualizar(this.editingId()!, datos) : this.svc.crear(datos);
    obs.subscribe({
      next: () => {
        this.saving.set(false);
        this.showModal.set(false);
        toast.success(isEdit ? 'Medicamento actualizado' : 'Medicamento creado');
        this.cargarIndicadores();
        this.cargar(this.searchTerm());
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar.';
        this.error.set(msg);
      }
    });
  }

  confirmDelete(id: number): void { this.deletingId.set(id); this.showConfirm.set(true); }
  cancelDelete(): void { if (!this.deactivating()) this.showConfirm.set(false); }
  doDelete(): void {
    const id = this.deletingId();
    if (id === null || this.deactivating()) return;
    this.deactivating.set(true);
    this.svc.desactivar(id).subscribe({
      next: () => {
        this.deactivating.set(false);
        this.showConfirm.set(false);
        toast.success('Medicamento desactivado');
        this.cargarIndicadores();
        this.cargar(this.searchTerm());
      },
      error: () => {
        this.deactivating.set(false);
        toast.error('No se pudo desactivar el medicamento.');
      }
    });
  }

  ir(p: number): void {
    if (p < 0 || p >= this.totalPag()) return;
    this.pagina.set(p);
    if (this.allItemsForSort()) return;
    this.cargar(this.searchTerm());
  }
  pages(): number[] {
    const count = Math.min(this.totalPag(), 5);
    const start = Math.max(0, Math.min(this.pagina() - 2, this.totalPag() - count));
    return Array.from({ length: count }, (_, index) => start + index);
  }
  stockPct(m: MedicamentoResponse): number { if (!m.stockMinimo) return 100; return Math.min(100, Math.round((m.stock / (m.stockMinimo * 4)) * 100)); }
  stockClass(m: MedicamentoResponse): string { const p = this.stockPct(m); return p <= 25 ? 'danger' : p <= 50 ? 'warn' : 'ok'; }
  diasVencer(f: string): number { return Math.ceil((new Date(f).getTime() - Date.now()) / 86400000); }
  esVencido(f?: string): boolean { return !!f && this.diasVencer(f) < 0; }
  get f() { return this.form.controls; }
}

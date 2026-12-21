import { Component, OnInit, signal, computed, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { Building2, LucideAngularModule, Mail, Pencil, Phone, Plus, Search, X } from 'lucide-angular';
import { toast } from 'ngx-sonner';
import { ProveedorService, ProveedorResponse } from '../../core/services/proveedor.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';
import { cleanPhone, filterFormInput, PHONE_MAX_LENGTH, PHONE_PATTERN } from '../../shared/contact-input';

const supplierCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
type SupplierSortKey = 'nombre' | 'ruc';

function searchableText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
}

@Component({
  selector: 'app-proveedores',
  standalone: true,
  imports: [ReactiveFormsModule, NavIconComponent, A11yModule, LucideAngularModule],
  templateUrl: './proveedores.component.html',
  styleUrls: ['./proveedores.component.css']
})
export class ProveedoresComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  private readonly destroyRef = inject(DestroyRef);
  readonly Building2 = Building2;
  readonly Mail = Mail;
  readonly Pencil = Pencil;
  readonly Phone = Phone;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly X = X;

  items = signal<ProveedorResponse[]>([]);
  loading = signal(true);
  loadError = signal(false);
  saving = signal(false);
  showModal = signal(false);
  editingId = signal<number | null>(null);
  changingId = signal<number | null>(null);
  error = signal('');
  searchTerm = signal('');
  statusFilter = signal('');
  sortOrder = signal('');
  readonly sortKey = computed(() => this.sortOrder().split(':')[0]);
  readonly sortDir = computed(() => this.sortOrder().endsWith(':desc') ? 'desc' : 'asc');
  readonly pagina = signal(0);
  readonly porPagina = 10;
  form!: FormGroup;

  readonly hasFilters = computed(() => !!(this.searchTerm().trim() || this.statusFilter()));

  readonly sortedItems = computed(() => {
    const query = searchableText(this.searchTerm().trim());
    const status = this.statusFilter();
    const [key, direction] = this.sortOrder().split(':');
    const matches = this.items().filter(supplier =>
      (!status || supplier.activo === (status === 'active')) &&
      (!query || [supplier.nombre, supplier.ruc, supplier.email, supplier.telefono]
        .some(value => searchableText(value ?? '').includes(query)))
    );

    if (key !== 'nombre' && key !== 'ruc') return matches;
    const multiplier = direction === 'desc' ? -1 : 1;
    return matches.sort((a, b) => supplierCollator.compare(a[key], b[key]) * multiplier);
  });

  readonly totalPaginas = computed(() => Math.ceil(this.sortedItems().length / this.porPagina));
  readonly proveedoresVisibles = computed(() => {
    const inicio = this.pagina() * this.porPagina;
    return this.sortedItems().slice(inicio, inicio + this.porPagina);
  });
  readonly paginasVisibles = computed(() => {
    const cantidad = Math.min(this.totalPaginas(), 5);
    const inicio = Math.max(0, Math.min(this.pagina() - 2, this.totalPaginas() - cantidad));
    return Array.from({ length: cantidad }, (_, i) => inicio + i);
  });

  constructor(private svc: ProveedorService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
      ruc: ['', [Validators.required, Validators.pattern(/^\d{11}$/)]],
      direccion: ['', Validators.maxLength(200)],
      telefono: ['', [Validators.maxLength(PHONE_MAX_LENGTH), Validators.pattern(PHONE_PATTERN)]],
      email: ['', [Validators.email, Validators.maxLength(120)]]
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.svc.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: suppliers => {
        this.items.set(suppliers);
        this.irPagina(this.pagina());
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  clearFilters(): void {
    this.cambiarBusqueda('');
    this.cambiarEstadoFiltro('');
  }

  cambiarBusqueda(value: string): void {
    this.searchTerm.set(value);
    this.pagina.set(0);
  }

  cambiarEstadoFiltro(value: string): void {
    this.statusFilter.set(value);
    this.pagina.set(0);
  }

  cambiarOrden(value: string): void {
    this.sortOrder.set(value);
    this.pagina.set(0);
  }

  toggleSort(key: SupplierSortKey): void {
    this.cambiarOrden(`${key}:${this.sortKey() === key && this.sortDir() === 'asc' ? 'desc' : 'asc'}`);
  }

  irPagina(pagina: number): void {
    this.pagina.set(Math.max(0, Math.min(pagina, this.totalPaginas() - 1)));
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset();
    this.error.set('');
    this.showModal.set(true);
  }

  openEdit(supplier: ProveedorResponse): void {
    this.editingId.set(supplier.id);
    this.form.reset(supplier);
    this.error.set('');
    this.showModal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) this.showModal.set(false);
  }

  filtrarContacto(campo: 'ruc' | 'telefono', event: Event): void {
    const clean = campo === 'telefono' ? cleanPhone : (value: string) => value.replace(/\D/g, '').slice(0, 11);
    filterFormInput(event, this.f[campo], clean);
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const id = this.editingId();
    const data = { ...this.form.value, nombre: this.form.value.nombre.trim() };
    const request = id === null ? this.svc.crear(data) : this.svc.actualizar(id, data);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.showModal.set(false);
        this.cache.invalidarProveedores();
        toast.success(id === null ? 'Proveedor creado' : 'Proveedor actualizado');
        this.cargar();
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar proveedor.';
        this.error.set(msg);
        toast.error(msg);
      }
    });
  }

  toggleEstado(supplier: ProveedorResponse): void {
    if (this.changingId() !== null) return;

    const active = !supplier.activo;
    this.changingId.set(supplier.id);
    this.svc.cambiarEstado(supplier.id, active).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.items.update(items => items.map(item => item.id === supplier.id ? { ...item, activo: active } : item));
        this.irPagina(this.pagina());
        this.changingId.set(null);
        this.cache.invalidarProveedores();
        toast.success(active ? 'Proveedor activado' : 'Proveedor desactivado');
      },
      error: () => {
        this.changingId.set(null);
        toast.error('No se pudo cambiar el estado.');
      }
    });
  }

  get f() { return this.form.controls; }
}

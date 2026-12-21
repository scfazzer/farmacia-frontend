import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { LucideAngularModule, Mail, Pencil, Phone, Plus, Search, UserCheck, UserMinus, Users, X } from 'lucide-angular';
import { toast } from 'ngx-sonner';
import { ClienteService, ClienteResponse } from '../../core/services/cliente.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';
import { cleanPersonName, cleanPhone, filterFormInput, PERSON_NAME_PATTERN, PHONE_MAX_LENGTH, PHONE_PATTERN } from '../../shared/contact-input';

export type ClienteSortKey = 'nombre' | 'dni';
type EstadoDirectorio = 'todos' | 'activos' | 'inactivos';

const CLIENTE_INPUTS = {
  nombre: (value: string) => cleanPersonName(value).slice(0, 150),
  dni: (value: string) => value.replace(/\D/g, '').slice(0, 8),
  telefono: cleanPhone,
};

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePipe, NavIconComponent, A11yModule, LucideAngularModule, RouterLink],
  templateUrl: './clientes.component.html',
  styleUrls: ['./clientes.component.css']
})
export class ClientesComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  readonly Pencil = Pencil;
  readonly Phone = Phone;
  readonly Mail = Mail;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly X = X;
  items   = signal<ClienteResponse[]>([]);
  filtered = signal<ClienteResponse[]>([]);
  readonly estadoDirectorio = signal<EstadoDirectorio>('todos');
  readonly estadosDirectorio = [
    { id: 'todos', nombre: 'Clientes registrados', icono: Users },
    { id: 'activos', nombre: 'Activos', icono: UserCheck },
    { id: 'inactivos', nombre: 'Inactivos', icono: UserMinus },
  ] as const;
  readonly totalesDirectorio = computed(() => {
    const todos = this.items().length;
    const activos = this.items().filter(cliente => cliente.activo).length;
    return { todos, activos, inactivos: todos - activos };
  });
  readonly pagina = signal(0);
  readonly porPagina = 10;
  readonly totalPaginas = computed(() => Math.ceil(this.filtered().length / this.porPagina));
  readonly clientesVisibles = computed(() => {
    const inicio = this.pagina() * this.porPagina;
    return this.filtered().slice(inicio, inicio + this.porPagina);
  });
  readonly paginasVisibles = computed(() => {
    const cantidad = Math.min(this.totalPaginas(), 5);
    const inicio = Math.max(0, Math.min(this.pagina() - 2, this.totalPaginas() - cantidad));
    return Array.from({ length: cantidad }, (_, i) => inicio + i);
  });
  loading = signal(true); saving = signal(false);
  showModal = signal(false);
  editingId = signal<number|null>(null); changingId = signal<number|null>(null);
  error = signal('');
  loadError = signal(false);
  searchQ = signal('');
  sortOrder = signal('');
  readonly sortKey = computed(() => this.sortOrder().split(':')[0]);
  readonly sortDir = computed(() => this.sortOrder().endsWith(':desc') ? 'desc' : 'asc');

  toggleSort(key: ClienteSortKey): void {
    const direction = this.sortKey() === key && this.sortDir() === 'asc' ? 'desc' : 'asc';
    this.sortOrder.set(`${key}:${direction}`);
    this.filter(true);
  }
  form!: FormGroup;

  constructor(private svc: ClienteService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150),
        Validators.pattern(PERSON_NAME_PATTERN)]],
      dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
      telefono: ['', [Validators.maxLength(PHONE_MAX_LENGTH), Validators.pattern(PHONE_PATTERN)]],
      email: ['', [Validators.email, Validators.maxLength(120)]],
      direccion: ['', Validators.maxLength(200)], fechaNacimiento: ['']
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.svc.listar().subscribe({
      next: r => { this.items.set(r); this.filter(); this.loading.set(false); },
      error: () => { this.loadError.set(true); this.loading.set(false); }
    });
  }

  filter(reiniciarPagina = false): void {
    const q = this.searchQ().trim().toLocaleLowerCase('es-PE');
    let list = !q ? this.items() : this.items().filter(c =>
      c.nombre.toLowerCase().includes(q) || c.dni.includes(q) ||
      (c.email || '').toLowerCase().includes(q)
    );
    const estado = this.estadoDirectorio();
    if (estado !== 'todos') list = list.filter(cliente => cliente.activo === (estado === 'activos'));
    const [key, direction] = this.sortOrder().split(':');
    if (key === 'nombre' || key === 'dni') {
      const multiplier = direction === 'desc' ? -1 : 1;
      list = [...list].sort((a, b) => a[key].localeCompare(b[key], 'es-PE') * multiplier);
    }
    this.filtered.set(list);
    this.irPagina(reiniciarPagina ? 0 : this.pagina());
  }

  seleccionarEstado(estado: EstadoDirectorio): void {
    this.estadoDirectorio.set(estado);
    this.filter(true);
  }

  irPagina(pagina: number): void {
    this.pagina.set(Math.max(0, Math.min(pagina, this.totalPaginas() - 1)));
  }

  changeSort(event: Event): void {
    this.sortOrder.set((event.target as HTMLSelectElement).value);
    this.filter(true);
  }

  clearSearch(): void {
    this.searchQ.set('');
    this.filter(true);
  }

  initials(nombre: string): string {
    return nombre.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
  }

  onSearch(e: Event): void { this.searchQ.set((e.target as HTMLInputElement).value); this.filter(true); }

  filterInput(field: keyof typeof CLIENTE_INPUTS, event: Event): void {
    filterFormInput(event, this.f[field], CLIENTE_INPUTS[field]);
  }

  openCreate(): void { this.editingId.set(null); this.form.reset(); this.error.set(''); this.showModal.set(true); }
  openEdit(c: ClienteResponse): void {
    this.editingId.set(c.id);
    this.form.reset({ ...c, fechaNacimiento: c.fechaNacimiento?.slice(0, 10) });
    this.error.set('');
    this.showModal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) {
      this.showModal.set(false);
    }
  }

  save(): void {
    if (this.saving()) return;
    for (const field of ['nombre', 'telefono', 'email', 'direccion']) {
      const control = this.f[field];
      if (typeof control.value === 'string') control.setValue(control.value.trim());
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const isEdit = !!this.editingId();
    const obs = isEdit ? this.svc.actualizar(this.editingId()!, this.form.value) : this.svc.crear(this.form.value);
    obs.subscribe({
      next: () => {
        this.saving.set(false);
        this.showModal.set(false);
        this.cache.invalidarClientes();
        toast.success(isEdit ? 'Cliente actualizado' : 'Cliente registrado');
        this.cargar();
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar cliente.';
        this.error.set(msg);
      }
    });
  }

  toggleEstado(c: ClienteResponse): void {
    if (this.changingId() !== null) return;
    this.changingId.set(c.id);
    this.svc.cambiarEstado(c.id, !c.activo).subscribe({
      next: () => {
        this.changingId.set(null);
        this.cache.invalidarClientes();
        toast.success(`Cliente ${!c.activo ? 'activado' : 'desactivado'}`);
        this.cargar();
      },
      error: () => {
        this.changingId.set(null);
        toast.error('No se pudo cambiar el estado.');
      }
    });
  }
  get f() { return this.form.controls; }
}

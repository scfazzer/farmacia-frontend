import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { toast } from 'ngx-sonner';
import { ClienteService, ClienteResponse, ClienteRequest } from '../../core/services/cliente.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';

export type ClienteSortKey = 'nombre' | 'dni';

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePipe, NavIconComponent, A11yModule],
  templateUrl: './clientes.component.html',
  styleUrls: ['./clientes.component.css']
})
export class ClientesComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  items   = signal<ClienteResponse[]>([]);
  filtered = signal<ClienteResponse[]>([]);
  loading = signal(true); saving = signal(false);
  showModal = signal(false); showConfirm = signal(false);
  editingId = signal<number|null>(null); changingId = signal<number|null>(null);
  error = signal(''); success = signal('');
  searchQ = signal('');
  sortKey = signal<ClienteSortKey | null>(null);
  sortDir = signal<'asc' | 'desc'>('asc');
  form!: FormGroup;

  constructor(private svc: ClienteService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', Validators.required],
      dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
      telefono: [''], email: ['', Validators.email],
      direccion: [''], fechaNacimiento: ['']
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.svc.listar().subscribe({
      next: r => { this.items.set(r); this.filter(); this.loading.set(false); },
      error: () => { this.error.set('Error al cargar.'); this.loading.set(false); }
    });
  }

  filter(): void {
    const q = this.searchQ().toLowerCase();
    let list = !q ? this.items() : this.items().filter(c =>
      c.nombre.toLowerCase().includes(q) || c.dni.includes(q) ||
      (c.email || '').toLowerCase().includes(q)
    );
    const key = this.sortKey();
    if (key) {
      const dir = this.sortDir() === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => a[key].localeCompare(b[key]) * dir);
    }
    this.filtered.set(list);
  }

  toggleSort(key: ClienteSortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    }
    this.filter();
  }

  onSearch(e: Event): void { this.searchQ.set((e.target as HTMLInputElement).value); this.filter(); }
  openCreate(): void { this.editingId.set(null); this.form.reset(); this.error.set(''); this.showModal.set(true); }
  openEdit(c: ClienteResponse): void { this.editingId.set(c.id); this.form.patchValue({...c}); this.error.set(''); this.showModal.set(true); }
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
        this.cache.invalidarClientes();
        toast.success(isEdit ? 'Cliente actualizado' : 'Cliente registrado');
        this.cargar();
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar cliente.';
        this.error.set(msg);
        toast.error(msg);
      }
    });
  }

  toggleEstado(c: ClienteResponse): void {
    this.svc.cambiarEstado(c.id, !c.activo).subscribe({
      next: () => {
        this.cache.invalidarClientes();
        toast.success(`Cliente ${!c.activo ? 'activado' : 'desactivado'}`);
        this.cargar();
      },
      error: () => toast.error('No se pudo cambiar el estado.')
    });
  }
  get f() { return this.form.controls; }
}

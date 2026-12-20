import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { toast } from 'ngx-sonner';
import { ProveedorService, ProveedorResponse } from '../../core/services/proveedor.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';

export type ProveedorSortKey = 'nombre' | 'ruc';

@Component({
  selector: 'app-proveedores',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NavIconComponent, A11yModule],
  templateUrl: './proveedores.component.html',
  styleUrls: ['./proveedores.component.css']
})
export class ProveedoresComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  items   = signal<ProveedorResponse[]>([]);
  loading = signal(true); saving = signal(false);
  showModal = signal(false); editingId = signal<number|null>(null);
  error = signal(''); success = signal('');
  sortKey = signal<ProveedorSortKey | null>(null);
  sortDir = signal<'asc' | 'desc'>('asc');
  form!: FormGroup;

  sortedItems = computed(() => {
    const list = this.items();
    const key = this.sortKey();
    if (!key) return list;
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => a[key].localeCompare(b[key]) * dir);
  });

  toggleSort(key: ProveedorSortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    }
  }

  constructor(private svc: ProveedorService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', Validators.required],
      ruc: ['', [Validators.required, Validators.pattern(/^\d{11}$/)]],
      direccion: [''], telefono: [''], email: ['', Validators.email]
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.svc.listar().subscribe({ next: r => { this.items.set(r); this.loading.set(false); }, error: () => this.loading.set(false) });
  }

  openCreate(): void { this.editingId.set(null); this.form.reset(); this.error.set(''); this.showModal.set(true); }
  openEdit(p: ProveedorResponse): void { this.editingId.set(p.id); this.form.patchValue(p); this.error.set(''); this.showModal.set(true); }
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
        this.cache.invalidarProveedores();
        toast.success(isEdit ? 'Proveedor actualizado' : 'Proveedor creado');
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
  toggleEstado(p: ProveedorResponse): void {
    this.svc.cambiarEstado(p.id, !p.activo).subscribe({
      next: () => {
        this.cache.invalidarProveedores();
        toast.success(`Proveedor ${!p.activo ? 'activado' : 'desactivado'}`);
        this.cargar();
      },
      error: () => toast.error('No se pudo cambiar el estado.')
    });
  }
  get f() { return this.form.controls; }
}

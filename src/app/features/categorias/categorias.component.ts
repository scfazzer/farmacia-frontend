import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { toast } from 'ngx-sonner';
import { CategoriaService, CategoriaResponse } from '../../core/services/categoria.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';

@Component({
  selector: 'app-categorias',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NavIconComponent, A11yModule],
  templateUrl: './categorias.component.html',
  styleUrls: ['./categorias.component.css']
})
export class CategoriasComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  items   = signal<CategoriaResponse[]>([]);
  loading = signal(true); saving = signal(false);
  showModal = signal(false); editingId = signal<number|null>(null);
  error = signal(''); success = signal('');
  form!: FormGroup;

  constructor(private svc: CategoriaService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', Validators.required],
      descripcion: ['', Validators.maxLength(300)]
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.svc.listar().subscribe({ next: r => { this.items.set(r); this.loading.set(false); }, error: () => this.loading.set(false) });
  }

  openCreate(): void { this.editingId.set(null); this.form.reset(); this.error.set(''); this.showModal.set(true); }
  openEdit(c: CategoriaResponse): void { this.editingId.set(c.id); this.form.patchValue(c); this.error.set(''); this.showModal.set(true); }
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
        this.cache.invalidarCategorias();
        toast.success(isEdit ? 'Categoría actualizada' : 'Categoría creada');
        this.cargar();
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar categoría.';
        this.error.set(msg);
        toast.error(msg);
      }
    });
  }
  get f() { return this.form.controls; }
}

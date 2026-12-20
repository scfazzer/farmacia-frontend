import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { A11yModule } from '@angular/cdk/a11y';
import { ArrowRight, LucideAngularModule, Pencil, Plus, Search, Tag, X } from 'lucide-angular';
import { toast } from 'ngx-sonner';
import { CategoriaService, CategoriaResponse } from '../../core/services/categoria.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';

const categoryCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

function searchableText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
}

@Component({
  selector: 'app-categorias',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NavIconComponent, A11yModule, LucideAngularModule],
  templateUrl: './categorias.component.html',
  styleUrls: ['./categorias.component.css']
})
export class CategoriasComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ArrowRight = ArrowRight;
  readonly Pencil = Pencil;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly Tag = Tag;
  readonly X = X;
  readonly descriptionLimit = 300;

  items = signal<CategoriaResponse[]>([]);
  loading = signal(true);
  loadError = signal(false);
  saving = signal(false);
  showModal = signal(false);
  editingId = signal<number | null>(null);
  error = signal('');
  searchTerm = signal('');

  private readonly sortedItems = computed(() =>
    [...this.items()].sort((first, second) => categoryCollator.compare(first.nombre, second.nombre))
  );
  readonly filteredItems = computed(() => {
    const query = searchableText(this.searchTerm().trim());
    const categories = this.sortedItems();
    if (!query) return categories;
    return categories.filter(category =>
      searchableText(category.nombre).includes(query) ||
      searchableText(category.descripcion ?? '').includes(query)
    );
  });
  form!: FormGroup;

  constructor(private svc: CategoriaService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      nombre: ['', [Validators.required, Validators.pattern(/\S/)]],
      descripcion: ['', Validators.maxLength(this.descriptionLimit)]
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.svc.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: categories => {
        this.items.set(categories);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset({ nombre: '', descripcion: '' });
    this.error.set('');
    this.showModal.set(true);
  }

  openEdit(category: CategoriaResponse): void {
    this.editingId.set(category.id);
    this.form.reset(category);
    this.error.set('');
    this.showModal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) this.showModal.set(false);
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { nombre, descripcion } = this.form.value;
    const payload = { nombre: nombre.trim(), descripcion: descripcion?.trim() ?? '' };
    const id = this.editingId();
    this.saving.set(true);
    this.error.set('');
    const request = id === null ? this.svc.crear(payload) : this.svc.actualizar(id, payload);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.showModal.set(false);
        this.cache.invalidarCategorias();
        toast.success(id === null ? 'Categoría creada' : 'Categoría actualizada');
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

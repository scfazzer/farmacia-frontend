import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { Eye, EyeOff, LucideAngularModule, Pencil, Plus, Search, ShieldCheck, X } from 'lucide-angular';
import { toast } from 'ngx-sonner';
import { UsuarioService, UsuarioResponse } from '../../core/services/usuario.service';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';
import { cleanPersonName, filterFormInput, PERSON_NAME_PATTERN } from '../../shared/contact-input';

const accountCollator = new Intl.Collator('es', { sensitivity: 'base' });

function searchableText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [ReactiveFormsModule, NavIconComponent, A11yModule, LucideAngularModule],
  templateUrl: './usuarios.component.html',
  styleUrls: ['./usuarios.component.css']
})
export class UsuariosComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly Eye = Eye;
  readonly EyeOff = EyeOff;
  readonly Pencil = Pencil;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly ShieldCheck = ShieldCheck;
  readonly X = X;
  readonly roles = [
    { value: 'ADMIN', label: 'Administrador' },
    { value: 'EMPLEADO', label: 'Empleado' }
  ];

  items = signal<UsuarioResponse[]>([]);
  loading = signal(true);
  loadError = signal(false);
  saving = signal(false);
  showModal = signal(false);
  editingId = signal<number | null>(null);
  showPass = signal(false);
  error = signal('');
  pendingDeactivation = signal<UsuarioResponse | null>(null);
  changingId = signal<number | null>(null);
  searchTerm = signal('');
  roleFilter = signal('');
  statusFilter = signal('');
  form!: FormGroup;

  readonly hasFilters = computed(() => !!(this.searchTerm().trim() || this.roleFilter() || this.statusFilter()));
  readonly filteredItems = computed(() => {
    const query = searchableText(this.searchTerm().trim()).replace(/^@/, '');
    const role = this.roleFilter();
    const status = this.statusFilter();

    return this.items().filter(account =>
      (!role || account.rol === role) &&
      (!status || account.activo === (status === 'active')) &&
      (!query || searchableText(account.nombreCompleto).includes(query) ||
        searchableText(account.username).includes(query))
    ).sort((first, second) => accountCollator.compare(first.nombreCompleto, second.nombreCompleto));
  });

  constructor(private svc: UsuarioService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(3), Validators.pattern(/\S/)]],
      password: [''],
      nombreCompleto: ['', [Validators.required, Validators.pattern(PERSON_NAME_PATTERN)]],
      rol: ['EMPLEADO', Validators.required]
    });
    this.cargar();
  }

  cargar(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.svc.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: users => {
        this.items.set(users);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      }
    });
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.roleFilter.set('');
    this.statusFilter.set('');
  }

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
  }

  roleLabel(role: string): string {
    return this.roles.find(option => option.value === role)?.label ?? role;
  }

  openCreate(): void {
    this.editingId.set(null);
    this.f['password'].setValidators([Validators.required, Validators.minLength(6)]);
    this.form.reset({ username: '', password: '', nombreCompleto: '', rol: 'EMPLEADO' });
    this.openForm();
  }

  openEdit(user: UsuarioResponse): void {
    this.editingId.set(user.id);
    this.f['password'].clearValidators();
    this.form.reset({ ...user, password: '' });
    this.openForm();
  }

  private openForm(): void {
    this.error.set('');
    this.showPass.set(false);
    this.showModal.set(true);
  }

  closeModal(): void {
    if (!this.saving()) this.resetCredentials();
  }

  private resetCredentials(): void {
    this.showModal.set(false);
    this.showPass.set(false);
    this.f['password'].reset('');
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const id = this.editingId();
    const { username, nombreCompleto, rol, password } = this.form.value;
    const value = { username, nombreCompleto: nombreCompleto.trim(), rol, ...(password ? { password } : {}) };
    this.saving.set(true);
    this.error.set('');
    this.showPass.set(false);
    const request = id === null ? this.svc.crear(value) : this.svc.actualizar(id, value);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.resetCredentials();
        toast.success(id === null ? 'Usuario creado' : 'Usuario actualizado');
        this.cargar();
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al guardar usuario.';
        this.error.set(msg);
        toast.error(msg);
      }
    });
  }

  filtrarNombre(event: Event): void {
    filterFormInput(event, this.f['nombreCompleto'], cleanPersonName);
  }

  requestStatusChange(user: UsuarioResponse): void {
    if (user.activo) {
      this.pendingDeactivation.set(user);
    } else {
      this.toggleEstado(user);
    }
  }

  cancelDeactivation(): void {
    if (this.changingId() === null) this.pendingDeactivation.set(null);
  }

  toggleEstado(user: UsuarioResponse): void {
    if (this.changingId() !== null) return;

    const active = !user.activo;
    this.changingId.set(user.id);
    this.svc.cambiarEstado(user.id, active).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        const actualStatus = updated?.activo ?? active;
        this.items.update(users => users.map(account =>
          account.id === user.id ? { ...account, activo: actualStatus } : account
        ));
        this.changingId.set(null);
        this.pendingDeactivation.set(null);
        toast.success(actualStatus ? 'Usuario activado' : 'Usuario desactivado');
      },
      error: () => {
        this.changingId.set(null);
        toast.error('No se pudo cambiar el estado.');
      }
    });
  }

  get f() { return this.form.controls; }
}

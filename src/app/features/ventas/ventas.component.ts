import { Component, computed, DestroyRef, OnInit, signal, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule, Validators } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { ActivatedRoute, Router } from '@angular/router';
import { Ban, Banknote, Calculator, LucideAngularModule, Plus, ReceiptText, Search, X } from 'lucide-angular';
import { toast } from 'ngx-sonner';
import { VentaService, VentaResponse, VentaRequest } from '../../core/services/venta.service';
import { MedicamentoService, MedicamentoResponse } from '../../core/services/medicamento.service';
import { ClienteService, ClienteResponse } from '../../core/services/cliente.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';
import { EMPTY, expand, reduce } from 'rxjs';
import { NavIconComponent } from '../../shared/components/nav-icon/nav-icon.component';
import { MedicamentoComboboxComponent } from '../../shared/components/medicamento-combobox/medicamento-combobox.component';

import { MedicamentoMiniaturaComponent } from '../../shared/components/medicamento-miniatura/medicamento-miniatura.component';

export type VentaSortKey = 'id' | 'fechaVenta' | 'totalVenta';
type PeriodoVentas = '' | 'hoy' | 'semana' | 'mes';

@Component({
  selector: 'app-ventas',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePipe, DecimalPipe, NavIconComponent, MedicamentoComboboxComponent, MedicamentoMiniaturaComponent, A11yModule, LucideAngularModule],
  templateUrl: './ventas.component.html',
  styleUrls: ['./ventas.component.css', './ventas-pos.css', './ventas-boleta.css']
})
export class VentasComponent implements OnInit {
  private readonly cache = inject(CatalogoCacheService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });
  readonly Ban = Ban;
  readonly Banknote = Banknote;
  readonly Calculator = Calculator;
  readonly Plus = Plus;
  readonly ReceiptText = ReceiptText;
  readonly Search = Search;
  readonly X = X;
  items    = signal<VentaResponse[]>([]);
  filtered = signal<VentaResponse[]>([]);
  readonly ventasPorPagina = 10;
  readonly pagina = signal(0);
  readonly totalPaginas = computed(() => Math.ceil(this.filtered().length / this.ventasPorPagina));
  readonly paginasVisibles = computed(() => {
    const cantidad = Math.min(this.totalPaginas(), 5);
    const inicio = Math.max(0, Math.min(this.pagina() - 2, this.totalPaginas() - cantidad));
    return Array.from({ length: cantidad }, (_, indice) => inicio + indice);
  });
  readonly ventasVisibles = computed(() => {
    const inicio = this.pagina() * this.ventasPorPagina;
    return this.filtered().slice(inicio, inicio + this.ventasPorPagina);
  });
  medicamentos = signal<MedicamentoResponse[]>([]);
  clientes = signal<ClienteResponse[]>([]);
  loading  = signal(true); saving = signal(false);
  loadError = signal(false);
  catalogLoading = signal(true);
  catalogError = signal(false);
  showModal = signal(false); showDetalle = signal(false);
  showConfirmAnular = signal(false); anulandoId = signal<number | null>(null);
  anulando = signal(false);
  ventaDetalle = signal<VentaResponse|null>(null);
  error = signal('');
  searchQ = signal(''); filterEstado = signal('');
  readonly periodoVentas = signal<PeriodoVentas>('');
  readonly clienteFiltroId = signal<number | null>(null);
  readonly nombreClienteFiltro = computed(() => {
    const id = this.clienteFiltroId();
    if (id === null) return '';
    return this.clientes().find(cliente => cliente.id === id)?.nombre
      || this.items().find(venta => venta.clienteId === id && venta.clienteNombre)?.clienteNombre
      || `Cliente #${id}`;
  });
  readonly etiquetaPeriodoVentas = computed(() => ({
    '': 'Todo el historial',
    hoy: 'Hoy',
    semana: 'Esta semana',
    mes: 'Este mes',
  })[this.periodoVentas()]);
  readonly hasFilters = computed(() => !!(this.searchQ().trim() || this.filterEstado() || this.periodoVentas() || this.clienteFiltroId()));
  sortKey = signal<VentaSortKey>('id');
  sortDir = signal<'asc' | 'desc'>('desc');
  montoRecibido = signal<number | null>(null);
  posSearch = signal('');
  readonly categoriaVenta = signal('');
  readonly categoriasVenta = computed(() => {
    const categorias = new Map<number, string>();
    for (const medicamento of this.medicamentos()) {
      if (medicamento.categoriaNombre) categorias.set(medicamento.categoriaId, medicamento.categoriaNombre);
    }
    return [...categorias.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  });
  abrirBoletaAlGuardar = signal(true);
  private pagosRecibidos = new Map<number, number>();
  form!: FormGroup;

  constructor(private svc: VentaService, private medSvc: MedicamentoService,
              private cliSvc: ClienteService, private fb: FormBuilder) {}

  ngOnInit(): void {
    this.form = this.fb.group({
      clienteId: [null],
      observacion: [''],
      detalles: this.fb.array([])
    });
    this.route?.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const valor = params.get('periodo');
      const periodo = valor === 'hoy' || valor === 'semana' || valor === 'mes' ? valor : '';
      const cliente = params.get('clienteId') ?? '';
      const id = /^[1-9]\d*$/.test(cliente) && Number.isSafeInteger(Number(cliente)) ? Number(cliente) : null;
      if (periodo === this.periodoVentas() && id === this.clienteFiltroId()) return;
      this.periodoVentas.set(periodo);
      this.clienteFiltroId.set(id);
      this.filter(true);
    });
    this.cargar();
    this.cargarCatalogo();
    this.cache.getClientes().subscribe(r => this.clientes.set(r.filter(c => c.activo)));
  }

  get detallesArray(): FormArray { return this.form.get('detalles') as FormArray; }

  cargarCatalogo(): void {
    this.catalogLoading.set(true);
    this.catalogError.set(false);
    this.medSvc.listar(0, 100).pipe(
      expand((pagina, indice) => indice + 1 < pagina.totalPaginas ? this.medSvc.listar(indice + 1, 100) : EMPTY),
      reduce((medicamentos, pagina) => {
        medicamentos.push(...pagina.contenido);
        return medicamentos;
      }, [] as MedicamentoResponse[]),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: medicamentos => {
        this.medicamentos.set(medicamentos.filter(m => m.activo && m.stock > 0 && !this.esVencido(m.fechaVencimiento)));
        this.catalogLoading.set(false);
      },
      error: () => {
        this.catalogError.set(true);
        this.catalogLoading.set(false);
      }
    });
  }

  cargar(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.svc.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => { this.items.set(r); this.filter(); this.loading.set(false); },
      error: () => { this.loadError.set(true); this.loading.set(false); }
    });
  }

  filter(reiniciarPagina = false): void {
    const clienteId = this.clienteFiltroId();
    let r = clienteId === null ? this.items() : this.items().filter(venta => venta.clienteId === clienteId);
    const query = this.searchQ().trim().toLocaleLowerCase('es-PE');
    if (query) {
      const ticketQuery = query.replace(/^#\s*/, '');
      r = r.filter(v =>
        (v.clienteNombre ?? '').toLocaleLowerCase('es-PE').includes(query) ||
        (v.clienteDni ?? '').includes(query) ||
        (!!ticketQuery && v.id.toString().padStart(4, '0').includes(ticketQuery))
      );
    }
    if (this.filterEstado()) r = r.filter(v => v.estado === this.filterEstado());
    const periodo = this.periodoVentas();
    if (periodo) {
      const hoy = new Date();
      const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
      const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
      if (periodo === 'semana') inicio.setDate(inicio.getDate() - (hoy.getDay() + 6) % 7);
      if (periodo === 'mes') inicio.setDate(1);
      r = r.filter(venta => {
        const fecha = new Date(venta.fechaVenta);
        return fecha >= inicio && fecha < fin;
      });
    }

    const key = this.sortKey();
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    r = [...r].sort((a, b) => {
      if (key === 'id') return (a.id - b.id) * dir;
      if (key === 'totalVenta') return (a.totalVenta - b.totalVenta) * dir;
      return (new Date(a.fechaVenta).getTime() - new Date(b.fechaVenta).getTime()) * dir;
    });
    this.filtered.set(r);
    this.irPagina(reiniciarPagina ? 0 : this.pagina());
  }

  irPagina(pagina: number): void {
    this.pagina.set(Math.max(0, Math.min(pagina, this.totalPaginas() - 1)));
  }

  toggleSort(key: VentaSortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('desc');
    }
    this.filter(true);
  }

  changeSort(value: string): void {
    const [key, direction] = value.split(':');
    if (key !== 'id' && key !== 'fechaVenta' && key !== 'totalVenta') return;
    this.sortKey.set(key);
    this.sortDir.set(direction === 'asc' ? 'asc' : 'desc');
    this.filter(true);
  }

  imprimirTicket(): void {
    window.print();
  }

  onSearch(e: Event): void { this.searchQ.set((e.target as HTMLInputElement).value); this.filter(true); }
  onFilterEstado(e: Event): void { this.setEstadoFiltro((e.target as HTMLSelectElement).value); }
  setEstadoFiltro(estado: string): void { this.filterEstado.set(estado); this.filter(true); }

  cambiarPeriodo(periodo: string): void {
    if (periodo !== '' && periodo !== 'hoy' && periodo !== 'semana' && periodo !== 'mes') return;
    this.periodoVentas.set(periodo);
    this.filter(true);
    if (this.route && this.router) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { periodo: periodo || null, clienteId: this.clienteFiltroId() },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  limpiarFiltros(): void {
    this.searchQ.set('');
    this.filterEstado.set('');
    this.clienteFiltroId.set(null);
    this.cambiarPeriodo('');
  }

  openCreate(): void {
    this.detallesArray.clear();
    this.form.reset();
    this.montoRecibido.set(null);
    this.posSearch.set('');
    this.categoriaVenta.set('');
    this.agregarDetalle();
    this.error.set('');
    this.showModal.set(true);
  }
  closeModal(): void { if (!this.saving()) this.showModal.set(false); }

  catalogoFiltrado(): MedicamentoResponse[] {
    const q = this.posSearch().trim().toLowerCase();
    const categoria = this.categoriaVenta();
    const list = this.medicamentos().filter(m => !categoria || String(m.categoriaId) === categoria);
    if (!q) return categoria ? list : list.slice(0, 8);
    return list
      .filter(m =>
        m.nombre.toLowerCase().includes(q) ||
        (m.principioActivo || '').toLowerCase().includes(q) ||
        (m.presentacion || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }

  unidadesVendidas(venta: VentaResponse): number | null {
    return venta.detalles?.reduce((total, detalle) => total + detalle.cantidad, 0) ?? null;
  }

  onPosSearch(e: Event): void {
    this.posSearch.set((e.target as HTMLInputElement).value);
  }

  esVencido(fecha?: string): boolean {
    if (!fecha) return false;
    return Math.ceil((new Date(fecha).getTime() - Date.now()) / 86400000) < 0;
  }

  agregarRapido(med: MedicamentoResponse): void {
    if (this.esVencido(med.fechaVencimiento)) {
      toast.error(`${med.nombre} está vencido y no se puede vender.`);
      return;
    }
    const existingIdx = this.detallesArray.controls.findIndex(c => c.value.medicamentoId == med.id);
    if (existingIdx >= 0) {
      const ctrl = this.detallesArray.at(existingIdx);
      const nextQty = (Number(ctrl.value.cantidad) || 0) + 1;
      if (nextQty > med.stock) {
        toast.warning(`Stock máximo disponible para ${med.nombre}: ${med.stock}`);
        return;
      }
      ctrl.patchValue({ cantidad: nextQty });
      return;
    }

    const emptyIdx = this.detallesArray.controls.findIndex(c => !c.value.medicamentoId);
    if (emptyIdx >= 0) {
      this.detallesArray.at(emptyIdx).patchValue({ medicamentoId: med.id, cantidad: 1 });
    } else {
      this.detallesArray.push(this.fb.group({
        medicamentoId: [med.id, Validators.required],
        cantidad: [1, [Validators.required, Validators.min(1)]]
      }));
    }
  }

  cambiarCantidad(index: number, delta: number): void {
    const ctrl = this.detallesArray.at(index);
    if (!ctrl) return;
    const med = this.getMed(ctrl.value.medicamentoId);
    const next = Math.max(1, (Number(ctrl.value.cantidad) || 1) + delta);
    if (med && next > med.stock) {
      toast.warning(`Stock máximo disponible: ${med.stock}`);
      return;
    }
    ctrl.patchValue({ cantidad: next });
  }

  getMed(id: any): MedicamentoResponse | undefined {
    return this.medicamentos().find(m => m.id == id);
  }

  subtotalDetalle(index: number): number {
    const ctrl = this.detallesArray.at(index);
    if (!ctrl) return 0;
    const med = this.getMed(ctrl.value.medicamentoId);
    return med ? med.precioVenta * (Number(ctrl.value.cantidad) || 0) : 0;
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (e.key === 'F2') {
      e.preventDefault();
      if (!this.showModal() && !this.showDetalle() && !this.showConfirmAnular()) {
        this.openCreate();
      } else if (this.showModal() && this.form.valid && !this.saving()) {
        this.save();
      }
    } else if (e.altKey && e.key.toLowerCase() === 'n' && this.showModal() && !this.saving()) {
      e.preventDefault();
      this.agregarDetalle();
    }
  }

  agregarDetalle(): void {
    this.detallesArray.push(this.fb.group({
      medicamentoId: [null, Validators.required],
      cantidad: [1, [Validators.required, Validators.min(1)]]
    }));
  }
  quitarDetalle(i: number): void { if (this.detallesArray.length > 1) this.detallesArray.removeAt(i); }

  totalCalculado(): number {
    return this.detallesArray.controls.reduce((sum, ctrl) => {
      const medId = ctrl.value.medicamentoId;
      const med = this.medicamentos().find(m => m.id == medId);
      return sum + (med ? med.precioVenta * (ctrl.value.cantidad || 0) : 0);
    }, 0);
  }

  getMedNombre(id: any): string {
    const m = this.medicamentos().find(x => x.id == id);
    return m ? `${m.nombre} (S/. ${m.precioVenta.toFixed(2)})` : '';
  }

  requiereRecetaEnVenta(): boolean {
    return this.detallesArray.controls.some(ctrl => {
      const med = this.medicamentos().find(m => m.id == ctrl.value.medicamentoId);
      return !!med?.requiereReceta;
    });
  }

  vueltoCalculado(): number | null {
    const recibido = this.montoRecibido();
    if (recibido === null || Number.isNaN(recibido)) return null;
    return (Math.round(recibido * 100) - Math.round(this.totalCalculado() * 100)) / 100;
  }

  faltaEfectivo(): boolean {
    return (this.vueltoCalculado() ?? 0) < 0;
  }

  setMontoRapido(monto: number): void {
    this.montoRecibido.set(Number(monto.toFixed(2)));
  }

  onMontoRecibidoInput(e: Event): void {
    const raw = (e.target as HTMLInputElement).value;
    this.montoRecibido.set(raw === '' ? null : Number(raw));
  }

  save(): void {
    if (this.form.invalid || this.saving() || this.faltaEfectivo()) return;
    const vencido = this.detallesArray.controls.find(ctrl => {
      const med = this.getMed(ctrl.value.medicamentoId);
      return this.esVencido(med?.fechaVencimiento);
    });
    if (vencido) {
      const med = this.getMed(vencido.value.medicamentoId);
      const msg = `${med?.nombre || 'Un medicamento'} está vencido y no se puede vender.`;
      this.error.set(msg);
      toast.error(msg);
      return;
    }
    if (this.requiereRecetaEnVenta() && !(this.form.value.observacion || '').trim()) {
      const msg = 'Uno o más productos requieren receta médica. Ingresa el N° de receta o médico en Observación.';
      this.error.set(msg);
      toast.warning(msg);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const req: VentaRequest = {
      clienteId: this.form.value.clienteId || undefined,
      observacion: this.form.value.observacion,
      detalles: this.detallesArray.value
    };
    this.svc.registrar(req).subscribe({
      next: (v) => {
        if (this.montoRecibido() !== null && !Number.isNaN(this.montoRecibido())) {
          this.pagosRecibidos.set(v.id, this.montoRecibido()!);
        }
        this.saving.set(false);
        this.showModal.set(false);
        toast.success(`Venta #${v.id.toString().padStart(4, '0')} registrada (S/. ${v.totalVenta.toFixed(2)})`);
        this.cargar();
        if (this.abrirBoletaAlGuardar()) {
          this.verDetalle(v);
        }
      },
      error: (e) => {
        this.saving.set(false);
        const msg = e?.error?.mensaje || 'Error al registrar.';
        this.error.set(msg);
        toast.error(msg);
      }
    });
  }

  verDetalle(v: VentaResponse): void { this.ventaDetalle.set(v); this.showDetalle.set(true); }

  anular(id: number): void {
    this.anulandoId.set(id);
    this.showConfirmAnular.set(true);
  }

  cancelAnular(): void {
    if (this.anulando()) return;
    this.showConfirmAnular.set(false);
    this.anulandoId.set(null);
  }

  doAnular(): void {
    const id = this.anulandoId();
    if (id === null || this.anulando()) return;
    this.anulando.set(true);
    this.svc.anular(id).subscribe({
      next: () => {
        this.anulando.set(false);
        this.showConfirmAnular.set(false);
        this.anulandoId.set(null);
        toast.success(`Venta #${id.toString().padStart(4, '0')} anulada`);
        this.cargar();
      },
      error: () => {
        this.anulando.set(false);
        toast.error('No se pudo anular la venta.');
      }
    });
  }

  opGravada(total: number): number {
    return Number((total / 1.18).toFixed(2));
  }

  igv(total: number): number {
    return Number((total - this.opGravada(total)).toFixed(2));
  }

  efectivoBoleta(v: VentaResponse): number {
    return this.pagosRecibidos.get(v.id) ?? v.totalVenta;
  }

  vueltoBoleta(v: VentaResponse): number {
    return Math.max(0, Number((this.efectivoBoleta(v) - v.totalVenta).toFixed(2)));
  }

  numeroALetras(monto: number): string {
    const entero = Math.floor(monto);
    const centavos = Math.round((monto - entero) * 100).toString().padStart(2, '0');
    if (entero === 0) return `CERO CON ${centavos}/100 SOLES`;

    const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
    const especiales = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
    const decenas = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CUARENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    decenas[5] = 'CINCUENTA';
    const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

    const convertirMenor1000 = (n: number): string => {
      if (n === 0) return '';
      if (n === 100) return 'CIEN';
      let res = '';
      const c = Math.floor(n / 100);
      const r = n % 100;
      if (c > 0) res += centenas[c] + (r > 0 ? ' ' : '');
      if (r >= 10 && r <= 19) return res + especiales[r - 10];
      if (r > 20 && r < 30) return res + 'VEINTI' + unidades[r - 20];
      const d = Math.floor(r / 10);
      const u = r % 10;
      if (d > 0) res += decenas[d] + (u > 0 ? ' Y ' : '');
      if (u > 0) res += unidades[u];
      return res.trim();
    };

    const miles = Math.floor(entero / 1000);
    const resto = entero % 1000;
    let texto = '';
    if (miles === 1) texto = 'MIL';
    else if (miles > 1) texto = `${convertirMenor1000(miles)} MIL`;
    if (resto > 0) texto += (texto ? ' ' : '') + convertirMenor1000(resto);

    return `${texto.trim()} CON ${centavos}/100 SOLES`;
  }

  ventasCompletadas(): number { return this.items().filter(v => v.estado === 'COMPLETADA').length; }
  ventasAnuladas(): number { return this.items().filter(v => v.estado === 'ANULADA').length; }
  readonly resumenVentas = computed(() => {
    const completadas = this.filtered().filter(venta => venta.estado === 'COMPLETADA');
    const importe = completadas.reduce((total, venta) => total + venta.totalVenta, 0);
    return {
      importe,
      cantidad: completadas.length,
      promedio: completadas.length ? importe / completadas.length : null,
    };
  });
}

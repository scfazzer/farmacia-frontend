import { MedicamentoMiniaturaComponent } from '../../shared/components/medicamento-miniatura/medicamento-miniatura.component';
import { Component, DestroyRef, ElementRef, NgZone, OnInit, signal, computed, effect, inject, viewChild } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { CommonModule, DatePipe, DecimalPipe } from "@angular/common";
import { RouterLink, Router } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { NgApexchartsModule, ApexAxisChartSeries, ApexChart, ApexXAxis, ApexYAxis, ApexDataLabels, ApexPlotOptions, ApexFill, ApexGrid, ApexTooltip } from "ng-apexcharts";
import { ArrowUpRight, CalendarDays, CalendarRange, ChevronRight, LucideAngularModule, Pill, RefreshCw, Search, ShoppingCart, Users } from "lucide-angular";
import { toast } from "ngx-sonner";
import { DashboardService } from "../../core/services/dashboard.service";
import { VentaService, VentaResponse } from "../../core/services/venta.service";
import { AuthService } from "../../core/services/auth.service";
import { DashboardData, MedicamentoResponse } from "../../core/models/dashboard.model";
import { DIAS_ALERTA_VENCIMIENTO } from "../../core/services/medicamento.service";

type LoadState = 'loading' | 'ready' | 'error';
type SalesPeriod = 'day' | 'week' | 'month';

interface SalesPoint {
  label: string;
  fullDate: string;
  total: number;
  count: number;
}

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SHORT_MONTH = new Intl.DateTimeFormat('es-PE', { month: 'short' });
const LONG_MONTH = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' });
const SHORT_DATE = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit' });
const TOPE_ESCALA_HORARIA = 10;

function horaMeridiana(hora: number): string {
  return `${hora % 12 || 12} ${hora % 24 < 12 ? 'a. m.' : 'p. m.'}`;
}
const ALTURA_GRAFICO_VENTAS = 220;

function ajustarLienzoVentas(chart: { el: HTMLElement }): void {
  const canvas = chart.el.querySelector<HTMLElement>('.apexcharts-canvas');
  const svg = canvas?.querySelector<SVGSVGElement>('.apexcharts-svg');
  const width = svg?.getAttribute('width');
  const height = svg?.getAttribute('height');
  if (!canvas || !svg || !width || !height) return;

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  chart.el.style.height = '100%';
  canvas.style.width = svg.style.width = '100%';
  canvas.style.height = '100cqh';
  svg.style.height = '100%';
}

function periodStart(date: Date, period: SalesPeriod, offset = 0): Date {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  if (period === 'month') return new Date(year, month + offset, 1);
  if (period === 'week') return new Date(year, month, day - (date.getDay() + 6) % 7 + offset * 7);
  return new Date(year, month, day + offset);
}

export interface SalesChartOptions {
  series: ApexAxisChartSeries;
  chart: ApexChart;
  xaxis: ApexXAxis;
  yaxis: ApexYAxis;
  dataLabels: ApexDataLabels;
  plotOptions: ApexPlotOptions;
  fill: ApexFill;
  grid: ApexGrid;
  tooltip: ApexTooltip;
  colors: string[];
}

@Component({
  selector: "app-dashboard",
  standalone: true,
  imports: [MedicamentoMiniaturaComponent, CommonModule, RouterLink, DatePipe, DecimalPipe, FormsModule, NgApexchartsModule, LucideAngularModule],
  templateUrl: "./dashboard.component.html",
  styleUrls: ["./dashboard.component.css"]
})
export class DashboardComponent implements OnInit {
  readonly diasAlertaVencimiento = DIAS_ALERTA_VENCIMIENTO;
  private readonly ventaSvc = inject(VentaService, { optional: true });
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  readonly ArrowUpRight = ArrowUpRight;
  readonly ChevronRight = ChevronRight;
  readonly RefreshCw = RefreshCw;
  readonly Search = Search;
  readonly ShoppingCart = ShoppingCart;
  readonly CalendarRange = CalendarRange;
  readonly CalendarDays = CalendarDays;
  readonly Pill = Pill;
  readonly Users = Users;
  readonly salesPeriods: readonly { key: SalesPeriod; label: string; size: number; description: string }[] = [
    { key: 'day', label: 'Días', size: 7, description: 'Últimos 7 días' },
    { key: 'week', label: 'Semanas', size: 8, description: 'Últimas 8 semanas · de lunes a domingo' },
    { key: 'month', label: 'Meses', size: 12, description: 'Últimos 12 meses' },
  ];
  readonly salesPeriod = signal<SalesPeriod>('day');
  readonly rankingPeriod = signal<SalesPeriod | 'all'>('all');
  readonly detallePeriodoAbierto = signal(false);
  readonly salesPeriodDescription = computed(() =>
    this.salesPeriods.find(period => period.key === this.salesPeriod())!.description
  );

  data           = signal<DashboardData | null>(null);
  stockBajo      = signal<MedicamentoResponse[]>([]);
  porVencer      = signal<MedicamentoResponse[]>([]);
  ventas         = signal<VentaResponse[]>([]);
  alertTab       = signal<'vencer' | 'stock'>('stock');
  readonly alertRowHeight = 72;
  readonly alertFooterHeight = 64;
  private readonly alertList = viewChild<ElementRef<HTMLElement>>('alertList');
  private readonly alertListHeight = signal(0);
  private readonly alertPageSize = computed(() => {
    if (!this.detallePeriodoAbierto()) return 4;
    const height = this.alertListHeight();
    const total = this.alertasActivas().length;
    const espacioSinPaginacion = Math.floor(height / this.alertRowHeight);
    return Math.max(4, espacioSinPaginacion >= total
      ? espacioSinPaginacion
      : Math.floor((height - this.alertFooterHeight) / this.alertRowHeight));
  });
  readonly alertPage = signal(0);
  readonly alertasActivas = computed(() => this.alertTab() === 'stock' ? this.stockBajo() : this.porVencer());
  readonly alturaMinimaAlertas = computed(() => {
    const estado = this.alertTab() === 'stock' ? this.stockState() : this.expiryState();
    const total = estado === 'ready' ? this.alertasActivas().length : 0;
    return Math.max(1, Math.min(total, 4)) * this.alertRowHeight + (total > 4 ? this.alertFooterHeight : 0);
  });
  readonly alertasVisibles = computed(() => {
    const inicio = this.alertPage() * this.alertPageSize();
    return this.alertasActivas().slice(inicio, inicio + this.alertPageSize());
  });
  readonly alertPages = computed(() => Math.ceil(this.alertasActivas().length / this.alertPageSize()));
  loading        = signal(true);
  readonly salesState = signal<LoadState>('loading');
  readonly stockState = signal<LoadState>('loading');
  readonly expiryState = signal<LoadState>('loading');
  readonly refreshing = computed(() =>
    this.loading() || [this.salesState(), this.stockState(), this.expiryState()].includes('loading')
  );
  error          = signal("");
  today          = new Date();
  busquedaHeader = "";

  constructor(private dashSvc: DashboardService, readonly auth: AuthService) {
    effect(onCleanup => {
      const list = this.alertList()?.nativeElement;
      if (!list || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) => this.zone.run(() => {
        const height = entry.contentRect.height;
        const prevSize = this.alertPageSize();
        this.alertListHeight.set(height);
        if (this.alertPageSize() !== prevSize) {
          this.alertPage.update(page => Math.min(
            Math.floor(page * prevSize / this.alertPageSize()),
            Math.max(0, this.alertPages() - 1),
          ));
        }
      }));
      observer.observe(list);
      onCleanup(() => observer.disconnect());
    });
  }

  ngOnInit(): void { this.cargar(); }

  alternarDetallePeriodo(): void {
    this.detallePeriodoAbierto.update(abierto => !abierto);
    if (!this.detallePeriodoAbierto()) this.alertPage.set(0);
  }

  seleccionarAlerta(tipo: 'vencer' | 'stock'): void {
    if (tipo === this.alertTab()) return;
    this.alertPage.set(0);
    this.alertTab.set(tipo);
  }

  irABuscarMedicamento(): void {
    const q = this.busquedaHeader.trim();
    const nav = q
      ? this.router.navigate(['/medicamentos'], { queryParams: { q } })
      : this.router.navigate(['/medicamentos']);
    void nav.catch(() => {
      toast.error('No se pudo abrir el catálogo de medicamentos.');
    });
  }

  cargar(manual = false): void {
    this.alertPage.set(0);
    this.loading.set(true);
    this.stockState.set('loading');
    this.expiryState.set('loading');
    this.salesState.set(this.ventaSvc ? 'loading' : 'error');
    this.error.set("");
    this.today = new Date();
    this.dashSvc.getResumen().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.data.set(r);
        this.loading.set(false);
        if (manual) toast.success("Indicadores actualizados");
      },
      error: () => {
        this.error.set(this.data()
          ? "No se pudo cargar el resumen. Se muestran los últimos indicadores disponibles."
          : "No se pudo cargar el resumen.");
        this.loading.set(false);
        toast.error("Error al actualizar el dashboard");
      }
    });
    this.dashSvc.getStockBajo().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: l => {
        this.stockBajo.set([...l].sort((a, b) => a.stock - b.stock));
        this.stockState.set('ready');
      },
      error: () => this.stockState.set('error')
    });
    this.dashSvc.getPorVencer(this.diasAlertaVencimiento).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: l => {
        const ordered = [...l].sort((a, b) =>
          (a.fechaVencimiento ?? '').localeCompare(b.fechaVencimiento ?? '')
        );
        this.porVencer.set(ordered);
        this.expiryState.set('ready');
      },
      error: () => this.expiryState.set('error')
    });
    this.ventaSvc?.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: v => {
        this.ventas.set(v);
        this.salesState.set('ready');
      },
      error: () => this.salesState.set('error')
    });
  }

  readonly diasVentasHorario = signal<7 | 28>(28);
  readonly celdaHorarioActiva = signal(0);

  moverFocoHorario(event: KeyboardEvent): void {
    const pasos: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const paso = pasos[event.key];
    const foco = event.target;
    if (paso === undefined || !(foco instanceof HTMLButtonElement)) return;
    if (!foco.classList.contains('dashboard-heatmap-cell')) return;
    event.preventDefault();
    const actual = this.celdaHorarioActiva();
    const columna = actual % 7;
    if ((paso === -1 && columna === 0) || (paso === 1 && columna === 6)) return;
    const celdas = (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('.dashboard-heatmap-cell');
    celdas[actual + paso]?.focus();
  }

  readonly ventasPorHorario = computed(() => {
    const dias = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
    const bloques = Array.from({ length: 12 }, (_, i) => ({
      hora: horaMeridiana(i * 2),
      rango: `${horaMeridiana(i * 2)} – ${horaMeridiana(i * 2 + 2)}`,
      conteos: dias.map(() => 0),
    }));
    const hoy = new Date();
    const inicio = periodStart(hoy, 'day', 1 - this.diasVentasHorario()).getTime();
    const fin = periodStart(hoy, 'day', 1).getTime();
    let total = 0;
    let maximo = 0;

    for (const venta of this.ventas()) {
      if (venta.estado !== 'COMPLETADA') continue;
      const fecha = new Date(venta.fechaVenta);
      const instante = fecha.getTime();
      if (!(instante >= inicio && instante < fin)) continue;
      const dia = (fecha.getDay() + 6) % 7;
      const bloque = bloques[Math.floor(fecha.getHours() / 2)];
      const cantidad = ++bloque.conteos[dia];
      maximo = Math.max(maximo, cantidad);
      total++;
    }

    return {
      dias, bloques, total,
      topeEscala: TOPE_ESCALA_HORARIA,
      superaEscala: maximo > TOPE_ESCALA_HORARIA,
      fechas: `${SHORT_DATE.format(inicio)} – ${SHORT_DATE.format(hoy)}`,
    };
  });

  readonly ventasSemana = computed(() => {
    const hoy = new Date();
    const inicio = periodStart(hoy, 'week').getTime();
    const fin = periodStart(hoy, 'day', 1).getTime();
    let total = 0;
    let count = 0;
    for (const venta of this.ventas()) {
      const fecha = new Date(venta.fechaVenta).getTime();
      if (venta.estado === 'COMPLETADA' && fecha >= inicio && fecha < fin) {
        total += venta.totalVenta;
        count++;
      }
    }
    return { total, count };
  });

  readonly salesPoints = computed<SalesPoint[]>(() => {
    const period = this.salesPeriods.find(option => option.key === this.salesPeriod())!;
    const today = new Date();
    const tomorrow = periodStart(today, 'day', 1);
    const buckets = new Map<number, SalesPoint>();

    for (let offset = 1 - period.size; offset <= 0; offset++) {
      const start = periodStart(today, period.key, offset);
      const shortDate = `${start.getDate().toString().padStart(2, '0')}/${(start.getMonth() + 1).toString().padStart(2, '0')}`;
      let label = offset === 0 ? 'Hoy' : WEEKDAYS[start.getDay()];
      let fullDate = shortDate;

      if (period.key === 'week') {
        const sunday = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
        label = SHORT_DATE.format(start);
        fullDate = `${label} – ${SHORT_DATE.format(sunday)}`;
      } else if (period.key === 'month') {
        label = SHORT_MONTH.format(start);
        fullDate = LONG_MONTH.format(start);
      }

      buckets.set(start.getTime(), { label, fullDate, total: 0, count: 0 });
    }

    for (const sale of this.ventas()) {
      if (sale.estado !== 'COMPLETADA') continue;
      const date = new Date(sale.fechaVenta);
      if (date >= tomorrow) continue;
      const bucket = buckets.get(periodStart(date, period.key).getTime());
      if (!bucket) continue;
      bucket.total += sale.totalVenta;
      bucket.count++;
    }

    return Array.from(buckets.values(), point => ({ ...point, total: Number(point.total.toFixed(2)) }));
  });

  readonly hasPeriodSales = computed(() => this.salesPoints().some(point => point.count > 0));

  salesChartOptions = computed<SalesChartOptions>(() => {
    const pts = this.salesPoints();
    return {
      series: [{ name: 'Ingresos', data: pts.map(p => p.total) }],
      chart: {
        type: 'bar',
        height: ALTURA_GRAFICO_VENTAS,
        parentHeightOffset: 0,
        redrawOnParentResize: true,
        toolbar: { show: false },
        fontFamily: 'Inter, sans-serif',
        events: { mounted: ajustarLienzoVentas, updated: ajustarLienzoVentas },
        animations: {
          enabled: typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches,
          speed: 300,
          animateGradually: { enabled: false },
          dynamicAnimation: { enabled: true, speed: 300 },
        }
      },
      colors: ['#059669'],
      plotOptions: {
        bar: {
          borderRadius: 4,
          borderRadiusApplication: 'end',
          columnWidth: '46%',
          distributed: false
        }
      },
      fill: { type: 'solid', opacity: 1 },
      dataLabels: { enabled: false },
      grid: {
        borderColor: 'rgba(6, 78, 59, 0.08)',
        strokeDashArray: 4,
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true } },
        padding: { top: 0, right: 8, bottom: 0, left: 8 }
      },
      xaxis: {
        categories: pts.map(p => p.label),
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: {
          style: { colors: '#5f736a', fontSize: '11px', fontWeight: 500 }
        }
      },
      yaxis: {
        tickAmount: 4,
        labels: {
          style: { colors: '#8ea198', fontSize: '11px' },
          formatter: (val: number) => `S/. ${val.toFixed(0)}`
        }
      },
      tooltip: {
        theme: 'dark',
        x: { formatter: (_value, options) => pts[options.dataPointIndex]?.fullDate ?? '' },
        y: {
          formatter: (val: number, opts: { dataPointIndex: number }) => {
            const pt = pts[opts.dataPointIndex];
            return `S/. ${val.toFixed(2)} (${pt?.count ?? 0} venta${pt?.count === 1 ? '' : 's'})`;
          }
        }
      }
    };
  });

  cambiarPeriodoRanking(periodo: string): void {
    if (periodo === 'all' || periodo === 'day' || periodo === 'week' || periodo === 'month') {
      this.rankingPeriod.set(periodo);
    }
  }

  topMedicamentos = computed(() => {
    const periodo = this.rankingPeriod();
    const hoy = new Date();
    const inicio = periodo === 'all' ? null : periodStart(hoy, periodo).getTime();
    const fin = periodStart(hoy, 'day', 1).getTime();
    const map = new Map<number, { id: number; nombre: string; cantidad: number; total: number; imagenUrl?: string | null }>();
    for (const v of this.ventas()) {
      if (v.estado !== 'COMPLETADA' || !v.detalles) continue;
      if (inicio !== null) {
        const fecha = new Date(v.fechaVenta).getTime();
        if (!(fecha >= inicio && fecha < fin)) continue;
      }
      for (const d of v.detalles) {
        const id = d.medicamentoId;
        const prev = map.get(id) ?? { id, nombre: d.medicamentoNombre || `Item #${id}`, cantidad: 0, total: 0 };
        if (d.medicamentoImagenUrl) prev.imagenUrl ??= d.medicamentoImagenUrl;
        prev.cantidad += d.cantidad || 0;
        prev.total += d.subtotal || 0;
        map.set(id, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 5);
  });

  rankingDona = computed(() => {
    const colores = ['#087252', '#2459a2', '#995000', '#76439b', '#a63c59'];
    const ranking = this.topMedicamentos();
    const total = ranking.reduce((suma, item) => suma + item.cantidad, 0);
    let acumulado = 0;
    const segmentos = ranking.map((item, indice) => {
      const inicio = total > 0 ? acumulado / total * 100 : 0;
      acumulado += item.cantidad;
      const fin = total > 0 ? acumulado / total * 100 : 0;
      return {
        ...item,
        color: colores[indice],
        proporcion: total > 0 ? item.cantidad / total : 0,
        tramo: `${colores[indice]} ${inicio}% ${fin}%`,
      };
    });

    return { total, segmentos, fondo: `conic-gradient(${segmentos.map(item => item.tramo).join(', ')})` };
  });

  proyeccionMensual = computed<number>(() => {
    const d = this.data();
    if (!d) return 0;
    const hoy = new Date();
    const diaDelMes = hoy.getDate();
    const diasEnMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
    if (diaDelMes === 0) return d.totalVentasMes;
    return (d.totalVentasMes / diaDelMes) * diasEnMes;
  });

  diasParaVencer(fecha: string): number {
    return Math.ceil((new Date(fecha).getTime() - Date.now()) / 86400000);
  }
  urgenciaBadge(dias: number): string {
    if (dias <= 7) return "badge-danger"; if (dias <= 30) return "badge-warning"; return "badge-info";
  }
}

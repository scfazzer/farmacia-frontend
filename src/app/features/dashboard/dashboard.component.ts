import { Component, OnInit, signal, computed, inject } from "@angular/core";
import { CommonModule, DatePipe, DecimalPipe } from "@angular/common";
import { RouterLink, Router } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { NgApexchartsModule, ApexAxisChartSeries, ApexChart, ApexXAxis, ApexYAxis, ApexDataLabels, ApexPlotOptions, ApexFill, ApexGrid, ApexTooltip } from "ng-apexcharts";
import { toast } from "ngx-sonner";
import { DashboardService } from "../../core/services/dashboard.service";
import { VentaService, VentaResponse } from "../../core/services/venta.service";
import { AuthService } from "../../core/services/auth.service";
import { DashboardData, MedicamentoResponse } from "../../core/models/dashboard.model";
import { NavIconComponent } from "../../shared/components/nav-icon/nav-icon.component";
import { DonutChartComponent, DonutSegment } from "../../shared/components/donut-chart/donut-chart.component";

export interface DailySalesPoint {
  label: string;
  fullDate: string;
  total: number;
  count: number;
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
  imports: [CommonModule, RouterLink, DatePipe, DecimalPipe, NavIconComponent, DonutChartComponent, FormsModule, NgApexchartsModule],
  templateUrl: "./dashboard.component.html",
  styleUrls: ["./dashboard.component.css"]
})
export class DashboardComponent implements OnInit {
  private readonly ventaSvc = inject(VentaService, { optional: true });
  private readonly router = inject(Router);

  data           = signal<DashboardData | null>(null);
  stockBajo      = signal<MedicamentoResponse[]>([]);
  porVencer      = signal<MedicamentoResponse[]>([]);
  ventas         = signal<VentaResponse[]>([]);
  alertTab       = signal<'vencer' | 'stock'>('vencer');
  insightTab     = signal<'inventario' | 'top'>('inventario');
  loading        = signal(true);
  error          = signal("");
  today          = new Date();
  busquedaHeader = "";

  constructor(private dashSvc: DashboardService, readonly auth: AuthService) {}

  ngOnInit(): void { this.cargar(); }

  irABuscarMedicamento(): void {
    const q = this.busquedaHeader.trim();
    const nav = q
      ? this.router.navigate(['/medicamentos'], { queryParams: { q } })
      : this.router.navigate(['/medicamentos']);
    nav.catch(() => {
      toast.error('No se pudo abrir el catálogo de medicamentos.');
    });
  }

  cargar(manual = false): void {
    this.loading.set(true);
    this.error.set("");
    this.dashSvc.getResumen().subscribe({
      next: r => {
        this.data.set(r);
        this.loading.set(false);
        if (manual) toast.success("Dashboard actualizado");
      },
      error: () => {
        this.error.set("No se pudo cargar el dashboard.");
        this.loading.set(false);
        toast.error("Error al actualizar el dashboard");
      }
    });
    this.dashSvc.getStockBajo().subscribe({
      next: l => {
        this.stockBajo.set(l.slice(0, 6));
        if (l.length > 0 && this.porVencer().length === 0) {
          this.alertTab.set('stock');
        }
      }
    });
    this.dashSvc.getPorVencer(60).subscribe({
      next: l => this.porVencer.set(l.slice(0, 6))
    });
    this.ventaSvc?.listar().subscribe({
      next: v => this.ventas.set(v)
    });
  }

  ultimasVentas = computed<VentaResponse[]>(() =>
    [...this.ventas()]
      .sort((a, b) => new Date(b.fechaVenta).getTime() - new Date(a.fechaVenta).getTime())
      .slice(0, 6)
  );

  ventasUltimos7Dias = computed<DailySalesPoint[]>(() => {
    const completadas = this.ventas().filter(v => v.estado === 'COMPLETADA');
    const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const points: DailySalesPoint[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);

      const y = d.getFullYear();
      const m = d.getMonth();
      const day = d.getDate();

      const delDia = completadas.filter(v => {
        const vd = new Date(v.fechaVenta);
        return vd.getFullYear() === y && vd.getMonth() === m && vd.getDate() === day;
      });

      const total = delDia.reduce((acc, cur) => acc + cur.totalVenta, 0);
      points.push({
        label: i === 0 ? 'Hoy' : diasSemana[d.getDay()],
        fullDate: `${day.toString().padStart(2, '0')}/${(m + 1).toString().padStart(2, '0')}`,
        total: Number(total.toFixed(2)),
        count: delDia.length
      });
    }
    return points;
  });

  salesChartOptions = computed<SalesChartOptions>(() => {
    const pts = this.ventasUltimos7Dias();
    return {
      series: [{ name: 'Ingresos', data: pts.map(p => p.total) }],
      chart: {
        type: 'bar',
        height: 215,
        toolbar: { show: false },
        fontFamily: 'Inter, sans-serif',
        animations: { enabled: true, speed: 450 }
      },
      colors: ['#059669'],
      plotOptions: {
        bar: {
          borderRadius: 8,
          borderRadiusApplication: 'end',
          columnWidth: '46%',
          distributed: false
        }
      },
      fill: {
        type: 'gradient',
        gradient: {
          shade: 'light',
          type: 'vertical',
          shadeIntensity: 0.2,
          gradientToColors: ['#34d399'],
          inverseColors: false,
          opacityFrom: 1,
          opacityTo: 0.88,
          stops: [0, 100]
        }
      },
      dataLabels: { enabled: false },
      grid: {
        borderColor: 'rgba(6, 78, 59, 0.08)',
        strokeDashArray: 4,
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true } },
        padding: { top: 0, right: 8, bottom: 0, left: 8 }
      },
      xaxis: {
        categories: pts.map(p => `${p.label} (${p.fullDate})`),
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: {
          style: { colors: '#5f736a', fontSize: '11px', fontWeight: 500 }
        }
      },
      yaxis: {
        labels: {
          style: { colors: '#8ea198', fontSize: '11px' },
          formatter: (val: number) => `S/. ${val.toFixed(0)}`
        }
      },
      tooltip: {
        theme: 'dark',
        y: {
          formatter: (val: number, opts: { dataPointIndex: number }) => {
            const pt = pts[opts.dataPointIndex];
            return `S/. ${val.toFixed(2)} (${pt?.count ?? 0} venta${pt?.count === 1 ? '' : 's'})`;
          }
        }
      }
    };
  });

  topMedicamentos = computed<{ nombre: string; cantidad: number; total: number }[]>(() => {
    const map = new Map<string, { nombre: string; cantidad: number; total: number }>();
    for (const v of this.ventas()) {
      if (v.estado !== 'COMPLETADA' || !v.detalles) continue;
      for (const d of v.detalles) {
        const key = d.medicamentoNombre || `Item #${d.medicamentoId}`;
        const prev = map.get(key) ?? { nombre: key, cantidad: 0, total: 0 };
        prev.cantidad += d.cantidad || 0;
        prev.total += d.subtotal || 0;
        map.set(key, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 5);
  });

  topMedicamentosChartOptions = computed<SalesChartOptions>(() => {
    const top = this.topMedicamentos();
    return {
      series: [{ name: 'Unidades vendidas', data: top.map(t => t.cantidad) }],
      chart: {
        type: 'bar',
        height: 220,
        toolbar: { show: false },
        fontFamily: 'Inter, sans-serif',
        animations: { enabled: true, speed: 450 }
      },
      colors: ['#047857'],
      plotOptions: {
        bar: {
          horizontal: true,
          borderRadius: 6,
          borderRadiusApplication: 'end',
          barHeight: '56%'
        }
      },
      fill: {
        type: 'gradient',
        gradient: {
          shade: 'light',
          type: 'horizontal',
          shadeIntensity: 0.15,
          gradientToColors: ['#34d399'],
          inverseColors: false,
          opacityFrom: 1,
          opacityTo: 0.9,
          stops: [0, 100]
        }
      },
      dataLabels: {
        enabled: true,
        style: { fontSize: '11px', fontWeight: 700, colors: ['#ffffff'] },
        formatter: (val: number | string) => `${val} u.`
      },
      grid: {
        borderColor: 'rgba(6, 78, 59, 0.08)',
        strokeDashArray: 4,
        xaxis: { lines: { show: true } },
        yaxis: { lines: { show: false } },
        padding: { top: 0, right: 16, bottom: 0, left: 4 }
      },
      xaxis: {
        categories: top.map(t => t.nombre),
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: {
          style: { colors: '#5f736a', fontSize: '11px' }
        }
      },
      yaxis: {
        labels: {
          style: { colors: '#31413a', fontSize: '11px', fontWeight: 600 },
          maxWidth: 180
        }
      },
      tooltip: {
        theme: 'dark',
        y: {
          formatter: (val: number, opts: { dataPointIndex: number }) => {
            const item = top[opts.dataPointIndex];
            return `${val} unidad(es) · S/. ${(item?.total ?? 0).toFixed(2)}`;
          }
        }
      }
    };
  });

  inventarioSegments = computed<DonutSegment[]>(() => {
    const d = this.data();
    if (!d) return [];
    const enAlerta = Math.min(d.totalMedicamentos, d.medicamentosStockBajo + d.medicamentosProximosAVencer);
    const saludable = Math.max(0, d.totalMedicamentos - enAlerta);
    return [
      { label: 'Saludable', value: saludable, colorVar: 'var(--accent)' },
      { label: 'Por vencer', value: d.medicamentosProximosAVencer, colorVar: 'var(--warning)' },
      { label: 'Stock crítico', value: d.medicamentosStockBajo, colorVar: 'var(--danger)' },
    ];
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

  progresoMesPct = computed<number>(() => {
    const hoy = new Date();
    const diasEnMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
    return Math.round((hoy.getDate() / diasEnMes) * 100);
  });

  diasParaVencer(fecha: string): number {
    return Math.ceil((new Date(fecha).getTime() - Date.now()) / 86400000);
  }
  urgenciaBadge(dias: number): string {
    if (dias <= 7) return "badge-danger"; if (dias <= 30) return "badge-warning"; return "badge-info";
  }
  stockPct(med: MedicamentoResponse): number {
    if (!med.stockMinimo) return 100;
    return Math.min(100, Math.round((med.stock / (med.stockMinimo * 4)) * 100));
  }
  stockClass(med: MedicamentoResponse): string {
    const p = this.stockPct(med); return p <= 25 ? 'danger' : p <= 50 ? 'warn' : 'ok';
  }
}

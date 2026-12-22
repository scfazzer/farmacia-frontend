import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { DashboardComponent } from './dashboard.component';
import { DashboardService } from '../../core/services/dashboard.service';
import { VentaResponse, VentaService } from '../../core/services/venta.service';
import { AuthService } from '../../core/services/auth.service';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { toast } from 'ngx-sonner';

function venta(id: number, dia: number, totalVenta: number, estado = 'COMPLETADA'): VentaResponse {
  return {
    id, totalVenta, estado, fechaVenta: new Date(2026, 11, dia, 12).toISOString(),
    clienteId: 1, clienteNombre: 'Ana', clienteDni: '12345678', observacion: '',
    usuarioId: 1, usuarioNombre: 'Admin', detalles: [],
  };
}

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let dashMock: { getResumen: jest.Mock; getStockBajo: jest.Mock; getPorVencer: jest.Mock };

  beforeEach(async () => {
    dashMock = {
      getResumen: jest.fn().mockReturnValue(of({ totalMedicamentos: 10, medicamentosStockBajo: 2, medicamentosProximosAVencer: 1, totalClientes: 5, ventasHoy: 3, totalVentasHoy: 100, ventasMes: 20, totalVentasMes: 500 })),
      getStockBajo: jest.fn().mockReturnValue(of([])),
      getPorVencer: jest.fn().mockReturnValue(of([])),
    };

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideRouter([]),
        { provide: DashboardService, useValue: dashMock },
        { provide: VentaService, useValue: { listar: jest.fn().mockReturnValue(of([])) } },
        { provide: AuthService, useValue: { currentUser: signal({ username: 'admin', nombreCompleto: 'Admin', rol: 'ADMIN' }) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load dashboard data on init and handle error', () => {
    expect(component.data()?.totalMedicamentos).toBe(10);
    expect(component.loading()).toBe(false);

    dashMock.getResumen.mockReturnValue(throwError(() => new Error('fail')));
    component.cargar();
    expect(component.error()).toContain('No se pudo cargar');
  });

  it('labels expiration alerts by urgency', () => {
    expect(component.urgenciaBadge(5)).toBe('badge-danger');
    expect(component.urgenciaBadge(15)).toBe('badge-warning');
    expect(component.urgenciaBadge(45)).toBe('badge-info');
    expect(component.diasParaVencer(new Date(Date.now() + 86400000 * 2).toISOString())).toBeGreaterThanOrEqual(1);

  });

  it('groups completed sales by day and by weekday and time of sale', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 20, 12));
    try {
      // Invalidar la proyección calculada en el render inicial con la fecha real.
      component.data.update(datos => datos && { ...datos });
      component.ventas.set([venta(1, 19, 25), venta(2, 20, 12.5), venta(3, 20, 8, 'ANULADA'), venta(4, 13, 50)]);

      const horario = component.ventasPorHorario();
      expect(horario.total).toBe(3);
      expect(horario.topeEscala).toBe(10);
      expect(horario.superaEscala).toBe(false);
      expect(horario.bloques[0].hora).toBe('12 a. m.');
      expect(horario.bloques[6].hora).toBe('12 p. m.');
      expect(horario.bloques[6].conteos).toEqual([0, 0, 0, 0, 0, 1, 2]);
      fixture.detectChanges();
      const selector: HTMLSelectElement = fixture.nativeElement.querySelector('.dashboard-hours-period');
      selector.value = '7';
      selector.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(component.ventasPorHorario().total).toBe(2);
      expect(fixture.nativeElement.querySelector('#dashboard-hours-window').textContent).toContain('14/12 – 20/12');
      selector.value = '28';
      selector.dispatchEvent(new Event('change'));
      expect(component.ventasPorHorario().total).toBe(3);
      expect(component.salesPoints()).toHaveLength(7);
      expect(component.salesPoints().slice(-2)).toEqual([
        expect.objectContaining({ fullDate: '19/12', total: 25, count: 1 }),
        { label: 'Hoy', fullDate: '20/12', total: 12.5, count: 1 },
      ]);
      expect(component.salesChartOptions().series).toEqual([{ name: 'Ingresos', data: [0, 0, 0, 0, 0, 25, 12.5] }]);
      const formatter = component.salesChartOptions().tooltip.y;
      if (Array.isArray(formatter) || !formatter?.formatter) throw new Error('Expected a sales tooltip formatter');
      expect(formatter.formatter(12.5, { dataPointIndex: 6 })).toBe('S/. 12.50 (1 venta)');
      expect(formatter.formatter(0, { dataPointIndex: 7 })).toBe('S/. 0.00 (0 ventas)');
      expect(component.proyeccionMensual()).toBe(775);
    } finally {
      jest.useRealTimers();
    }
  });

  it('groups weeks from Monday and includes the preceding calendar year in the monthly view', () => {
    jest.useFakeTimers().setSystemTime(new Date(2027, 0, 4, 12));
    try {
      component.ventas.set([
        { ...venta(1, 20, 25), fechaVenta: new Date(2026, 11, 31, 12).toISOString() },
        { ...venta(2, 20, 8), fechaVenta: new Date(2027, 0, 3, 12).toISOString() },
        { ...venta(3, 20, 12), fechaVenta: new Date(2027, 0, 4, 8).toISOString() },
        { ...venta(4, 20, 100, 'ANULADA'), fechaVenta: new Date(2027, 0, 4, 9).toISOString() },
        { ...venta(5, 20, 100), fechaVenta: new Date(2027, 0, 5, 9).toISOString() },
      ]);

      component.salesPeriod.set('week');
      expect(component.salesPoints()).toHaveLength(8);
      expect(component.salesPoints().slice(-2).map(({ total, count }) => [total, count])).toEqual([[33, 2], [12, 1]]);
      expect(component.ventasSemana()).toEqual({ total: 12, count: 1 });

      component.salesPeriod.set('month');
      expect(component.salesPoints()).toHaveLength(12);
      expect(component.salesPoints().slice(-2).map(({ total, count }) => [total, count])).toEqual([[25, 1], [20, 2]]);
      expect(component.salesChartOptions().series[0].data).toHaveLength(12);
    } finally {
      jest.useRealTimers();
    }
  });

  it('refreshes the dashboard and opens the medication catalog', () => {
    const notification = jest.spyOn(toast, 'success').mockImplementation(() => 1);
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const medication = { id: 1, nombre: 'Paracetamol' };
    dashMock.getStockBajo.mockReturnValue(of(Array.from({ length: 7 }, (_, i) => ({ ...medication, id: i + 1, stock: i }))));

    component.cargar(true);
    expect(component.stockBajo()).toHaveLength(7);
    expect(component.alertasVisibles()).toHaveLength(4);
    fixture.detectChanges();
    const enlaceInventario: HTMLAnchorElement = fixture.nativeElement.querySelector('.dashboard-alerts .dashboard-link');
    expect(enlaceInventario.getAttribute('href')).toBe('/medicamentos?vista=stock-bajo');
    component.alertPage.set(1);
    expect(component.alertasVisibles().map(item => item.id)).toEqual([5, 6, 7]);
    component.seleccionarAlerta('vencer');
    expect(component.alertPage()).toBe(0);
    fixture.detectChanges();
    expect(enlaceInventario.getAttribute('href')).toBe('/medicamentos?vista=por-vencer');
    component.seleccionarAlerta('stock');
    expect(component.alertTab()).toBe('stock');
    expect(notification).toHaveBeenCalledWith('Indicadores actualizados');
    component.irABuscarMedicamento();
    expect(navigate).toHaveBeenCalledWith(['/medicamentos']);

    component.data.set(null);
    expect(component.proyeccionMensual()).toBe(0);
    notification.mockRestore();
  });

  it('labels the medication search and reports navigation failures', async () => {
    const salesLinks = fixture.nativeElement.querySelectorAll('.dashboard-summary a[href^="/ventas"]');
    expect(Array.from(salesLinks, (link: Element) => link.getAttribute('href'))).toEqual([
      '/ventas?periodo=hoy', '/ventas?periodo=semana', '/ventas?periodo=mes',
    ]);
    const label: HTMLLabelElement = fixture.nativeElement.querySelector('label[for="dashboard-medication-search"]');
    expect(label.control?.id).toBe('dashboard-medication-search');
    jest.spyOn(TestBed.inject(Router), 'navigate').mockRejectedValue(new Error('Navigation failed'));
    const notification = jest.spyOn(toast, 'error').mockImplementation(() => 1);

    try {
      label.control?.closest('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
      expect(notification).toHaveBeenCalledWith('No se pudo abrir el catálogo de medicamentos.');
    } finally {
      notification.mockRestore();
    }
  });

  it('uses available panel height before paginating alerts', () => {
    const originalObserver = globalThis.ResizeObserver;
    let resizeList: ((height: number) => void) | undefined;
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        resizeList = height => callback([{ contentRect: { height } } as ResizeObserverEntry], this);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    const resizedFixture = TestBed.createComponent(DashboardComponent);
    try {
      dashMock.getStockBajo.mockReturnValue(of(Array.from({ length: 7 }, (_, id) => ({ id, stock: id }))));
      resizedFixture.detectChanges();
      const dashboard = resizedFixture.componentInstance;
      resizeList!(352);
      expect(dashboard.alertasVisibles()).toHaveLength(4);
      dashboard.alternarDetallePeriodo();
      resizeList!(424);
      expect(dashboard.alertasVisibles()).toHaveLength(5);
      resizeList!(504);
      expect(dashboard.alertasVisibles()).toHaveLength(7);
      expect(dashboard.alertPages()).toBe(1);
      dashboard.porVencer.set(dashboard.stockBajo());
      dashboard.stockBajo.update(items => items.slice(0, 1));
      dashboard.seleccionarAlerta('vencer');
      dashboard.seleccionarAlerta('stock');
      dashboard.seleccionarAlerta('vencer');
      expect(dashboard.alertasVisibles()).toHaveLength(7);
      dashboard.alternarDetallePeriodo();
      expect(dashboard.alertPage()).toBe(0);
      expect(dashboard.alertasVisibles()).toHaveLength(4);
    } finally {
      resizedFixture.destroy();
      globalThis.ResizeObserver = originalObserver;
    }
  });

  it('sends query param on search and computes topMedicamentos', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.busquedaHeader = 'paracetamol';
    component.irABuscarMedicamento();
    expect(navigate).toHaveBeenCalledWith(['/medicamentos'], { queryParams: { q: 'paracetamol' } });

    component.ventas.set([
      {
        ...venta(1, 20, 30),
        detalles: [
          { id: 1, medicamentoId: 1, medicamentoNombre: 'Paracetamol', medicamentoImagenUrl: 'https://example.com/foto.webp', cantidad: 4, precioUnitario: 5, subtotal: 20 },
          { id: 2, medicamentoId: 2, medicamentoNombre: 'Ibuprofeno', cantidad: 2, precioUnitario: 5, subtotal: 10 },
        ],
      } as never,
      {
        ...venta(2, 20, 50, 'ANULADA'),
        detalles: [
          { id: 3, medicamentoId: 3, medicamentoNombre: 'Anulado', cantidad: 10, precioUnitario: 5, subtotal: 50 },
        ],
      } as never,
    ]);

    expect(component.topMedicamentos()).toEqual([
      { id: 1, nombre: 'Paracetamol', cantidad: 4, total: 20, imagenUrl: 'https://example.com/foto.webp' },
      { id: 2, nombre: 'Ibuprofeno', cantidad: 2, total: 10 },
    ]);
    const dona = component.rankingDona();
    expect(dona.total).toBe(6);
    expect(dona.segmentos.map(item => item.proporcion)).toEqual([4 / 6, 2 / 6]);
  });

  it('keeps indicators and expiration alerts available when stock alerts fail', () => {
    dashMock.getStockBajo.mockReturnValue(throwError(() => new Error('fail')));
    component.cargar();
    fixture.detectChanges();

    expect(component.data()?.medicamentosStockBajo).toBe(2);
    expect(component.stockState()).toBe('error');
    expect(fixture.nativeElement.querySelector('.dashboard-alerts').textContent).toContain('No se pudo consultar el stock bajo');
    expect(component.expiryState()).toBe('ready');
    expect(component.refreshing()).toBe(false);
  });

  it('filters the ranking and its donut by the selected calendar period', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 9, 12));
    try {
      const fechas = [new Date(2026, 11, 9), new Date(2026, 11, 7), new Date(2026, 11, 6), new Date(2026, 10, 30)];
      component.ventas.set(fechas.map((fecha, i) => ({
        ...venta(i, 9, 10),
        fechaVenta: fecha.toISOString(),
        detalles: [{ id: i, medicamentoId: 1, medicamentoNombre: 'Paracetamol', medicamentoPresentacion: 'Tab',
          cantidad: 1, precioUnitario: 10, subtotal: 10 }],
      })));
      for (const [periodo, total] of [['day', 1], ['week', 2], ['month', 3], ['all', 4]] as const) {
        component.cambiarPeriodoRanking(periodo);
        expect(component.rankingDona().total).toBe(total);
      }
    } finally {
      jest.useRealTimers();
    }
  });
});

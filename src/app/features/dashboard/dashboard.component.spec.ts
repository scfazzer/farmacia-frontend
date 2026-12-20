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

  it('should compute urgenciaBadge, stockPct and stockClass', () => {
    expect(component.urgenciaBadge(5)).toBe('badge-danger');
    expect(component.urgenciaBadge(15)).toBe('badge-warning');
    expect(component.urgenciaBadge(45)).toBe('badge-info');
    expect(component.diasParaVencer(new Date(Date.now() + 86400000 * 2).toISOString())).toBeGreaterThanOrEqual(1);

    expect(component.stockPct({ stock: 5, stockMinimo: 0 } as never)).toBe(100);
    expect(component.stockClass({ stock: 2, stockMinimo: 10 } as never)).toBe('danger');
    expect(component.stockClass({ stock: 15, stockMinimo: 10 } as never)).toBe('warn');
    expect(component.stockClass({ stock: 35, stockMinimo: 10 } as never)).toBe('ok');
  });

  it('groups completed sales by day and keeps recent sales ordered', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 20, 12));
    try {
      component.ventas.set([venta(1, 19, 25), venta(2, 20, 12.5), venta(3, 20, 8, 'ANULADA'), venta(4, 13, 50)]);

      expect(component.ultimasVentas().map(item => item.id)).toEqual([2, 3, 1, 4]);
      expect(component.ventasUltimos7Dias()).toHaveLength(7);
      expect(component.ventasUltimos7Dias().slice(-2)).toEqual([
        expect.objectContaining({ fullDate: '19/12', total: 25, count: 1 }),
        { label: 'Hoy', fullDate: '20/12', total: 12.5, count: 1 },
      ]);
      expect(component.salesChartOptions().series).toEqual([{ name: 'Ingresos', data: [0, 0, 0, 0, 0, 25, 12.5] }]);
      const formatter = component.salesChartOptions().tooltip.y;
      if (Array.isArray(formatter) || !formatter?.formatter) throw new Error('Expected a sales tooltip formatter');
      expect(formatter.formatter(12.5, { dataPointIndex: 6 })).toBe('S/. 12.50 (1 venta)');
      expect(formatter.formatter(0, { dataPointIndex: 7 })).toBe('S/. 0.00 (0 ventas)');
      expect(component.proyeccionMensual()).toBe(775);
      expect(component.progresoMesPct()).toBe(65);
    } finally {
      jest.useRealTimers();
    }
  });

  it('refreshes the dashboard and opens the medication catalog', () => {
    const notification = jest.spyOn(toast, 'success').mockImplementation(() => 1);
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const medication = { id: 1, nombre: 'Paracetamol' };
    dashMock.getStockBajo.mockReturnValue(of(Array.from({ length: 7 }, () => medication)));

    component.cargar(true);
    expect(component.stockBajo()).toHaveLength(6);
    expect(component.alertTab()).toBe('stock');
    expect(notification).toHaveBeenCalledWith('Dashboard actualizado');
    expect(component.inventarioSegments().map(segment => segment.value)).toEqual([7, 1, 2]);
    component.irABuscarMedicamento();
    expect(navigate).toHaveBeenCalledWith(['/medicamentos']);

    component.data.set(null);
    expect(component.inventarioSegments()).toEqual([]);
    expect(component.proyeccionMensual()).toBe(0);
    notification.mockRestore();
  });

  it('labels the medication search and reports navigation failures', async () => {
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

  it('sends query param on search and computes topMedicamentos', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.busquedaHeader = 'paracetamol';
    component.irABuscarMedicamento();
    expect(navigate).toHaveBeenCalledWith(['/medicamentos'], { queryParams: { q: 'paracetamol' } });

    component.ventas.set([
      {
        ...venta(1, 20, 30),
        detalles: [
          { id: 1, medicamentoId: 1, medicamentoNombre: 'Paracetamol', cantidad: 4, precioUnitario: 5, subtotal: 20 },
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
      { nombre: 'Paracetamol', cantidad: 4, total: 20 },
      { nombre: 'Ibuprofeno', cantidad: 2, total: 10 },
    ]);
    expect(component.topMedicamentosChartOptions().series[0].data).toEqual([4, 2]);
  });
});

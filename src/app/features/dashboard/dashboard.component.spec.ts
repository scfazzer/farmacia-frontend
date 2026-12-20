import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { DashboardComponent } from './dashboard.component';
import { DashboardService } from '../../core/services/dashboard.service';
import { VentaService } from '../../core/services/venta.service';
import { AuthService } from '../../core/services/auth.service';
import { signal } from '@angular/core';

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
});

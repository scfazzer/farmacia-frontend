import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { VentasComponent } from './ventas.component';
import { VentaService } from '../../core/services/venta.service';
import { MedicamentoService } from '../../core/services/medicamento.service';
import { ClienteService } from '../../core/services/cliente.service';

const MED = {
  id: 1, nombre: 'Paracetamol', principioActivo: 'Paracetamol', presentacion: 'Tab', concentracion: '500mg',
  precioVenta: 5, precioCompra: 2, stock: 10, stockMinimo: 5, stockBajo: false, fechaVencimiento: '2027-01-01',
  requiereReceta: false, activo: true, categoriaId: 1, categoriaNombre: 'Cat', proveedorId: 1, proveedorNombre: 'Prov',
};

const VENTA = {
  id: 10, clienteId: 1, clienteNombre: 'Juan', clienteDni: '12345678',
  totalVenta: 10, estado: 'COMPLETADA', observacion: '', usuarioId: 1,
  usuarioNombre: 'Admin', fechaVenta: '2026-01-01T10:00:00', detalles: [],
};

describe('VentasComponent', () => {
  let component: VentasComponent;
  let fixture: ComponentFixture<VentasComponent>;
  let ventaMock: { listar: jest.Mock; registrar: jest.Mock; anular: jest.Mock };

  beforeEach(async () => {
    ventaMock = {
      listar: jest.fn().mockReturnValue(of([VENTA])),
      registrar: jest.fn().mockReturnValue(of(VENTA)),
      anular: jest.fn().mockReturnValue(of({ ...VENTA, estado: 'ANULADA' })),
    };

    await TestBed.configureTestingModule({
      imports: [VentasComponent],
      providers: [
        { provide: VentaService, useValue: ventaMock },
        { provide: MedicamentoService, useValue: { listar: () => of({ contenido: [MED] }) } },
        { provide: ClienteService, useValue: { listar: () => of([{ id: 1, nombre: 'Juan', dni: '12345678', telefono: '', email: '', direccion: '', fechaNacimiento: '', activo: true }]) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VentasComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load, search and filter by estado', () => {
    expect(component.filtered().length).toBe(1);
    component.onSearch({ target: { value: 'juan' } } as unknown as Event);
    expect(component.filtered().length).toBe(1);

    component.onFilterEstado({ target: { value: 'ANULADA' } } as unknown as Event);
    expect(component.filtered().length).toBe(0);
  });

  it('should create venta, manage detalles, compute total and anular', () => {
    component.openCreate();
    expect(component.detallesArray.length).toBe(1);
    component.agregarDetalle();
    expect(component.detallesArray.length).toBe(2);
    component.quitarDetalle(1);
    expect(component.detallesArray.length).toBe(1);

    component.detallesArray.at(0).patchValue({ medicamentoId: 1, cantidad: 2 });
    expect(component.totalCalculado()).toBe(10);
    expect(component.getMedNombre(1)).toContain('Paracetamol');

    component.save();
    expect(ventaMock.registrar).toHaveBeenCalled();

    ventaMock.registrar.mockReturnValue(throwError(() => ({ error: { mensaje: 'Stock insuficiente' } })));
    component.openCreate();
    component.detallesArray.at(0).patchValue({ medicamentoId: 1, cantidad: 1 });
    component.save();
    expect(component.error()).toBe('Stock insuficiente');
    component.closeModal();

    component.verDetalle(VENTA);
    expect(component.showDetalle()).toBe(true);

    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);
    component.anular(10);
    expect(ventaMock.anular).toHaveBeenCalledWith(10);
    confirmSpy.mockRestore();
  });

  it('sorts sales by id, total and date', () => {
    const olderSale = { ...VENTA, id: 11, totalVenta: 20, fechaVenta: '2025-12-31T10:00:00' };
    ventaMock.listar.mockReturnValue(of([VENTA, olderSale]));
    component.cargar();
    expect(component.filtered()).toEqual([olderSale, VENTA]);

    component.toggleSort('totalVenta');
    expect(component.filtered()).toEqual([olderSale, VENTA]);
    component.toggleSort('totalVenta');
    expect(component.filtered()).toEqual([VENTA, olderSale]);
    component.toggleSort('fechaVenta');
    expect(component.filtered()).toEqual([VENTA, olderSale]);
  });
});

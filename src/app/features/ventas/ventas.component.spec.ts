import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { VentasComponent } from './ventas.component';
import { VentaService } from '../../core/services/venta.service';
import { MedicamentoService } from '../../core/services/medicamento.service';
import { ClienteService } from '../../core/services/cliente.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';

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
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParams = new BehaviorSubject(convertToParamMap({}));
    ventaMock = {
      listar: jest.fn().mockReturnValue(of([VENTA])),
      registrar: jest.fn().mockReturnValue(of(VENTA)),
      anular: jest.fn().mockReturnValue(of({ ...VENTA, estado: 'ANULADA' })),
    };

    await TestBed.configureTestingModule({
      imports: [VentasComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams } },
        { provide: Router, useValue: { navigate: jest.fn().mockResolvedValue(true) } },
        { provide: VentaService, useValue: ventaMock },
        { provide: MedicamentoService, useValue: { listar: () => of({ contenido: [MED] }) } },
        { provide: ClienteService, useValue: { listar: () => of([{ id: 1, nombre: 'Juan', dni: '12345678', telefono: '', email: '', direccion: '', fechaNacimiento: '', activo: true }]) } },
        { provide: CatalogoCacheService, useValue: { getClientes: () => of([{ id: 1, nombre: 'Juan', dni: '12345678', telefono: '', email: '', direccion: '', fechaNacimiento: '', activo: true }]) } },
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

  it('paginates the matching sales and resets the page when selecting a period', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 9, 12));
    try {
      component.items.set([
        ...Array.from({ length: 11 }, (_, index) => ({ ...VENTA, id: index + 1, fechaVenta: '2026-12-09T09:00:00' })),
        { ...VENTA, id: 20, fechaVenta: '2026-12-07T00:00:00', estado: 'ANULADA' },
        { ...VENTA, id: 21, fechaVenta: '2026-12-06T23:59:59' },
        { ...VENTA, id: 22, fechaVenta: '2026-11-30T23:59:59' },
      ]);
      component.filter();
      expect(component.ventasVisibles()).toHaveLength(10);
      component.irPagina(1);
      expect(component.ventasVisibles()).toHaveLength(4);

      queryParams.next(convertToParamMap({ periodo: 'semana' }));
      expect(component.pagina()).toBe(0);
      expect(component.filtered()).toHaveLength(12);
      expect(component.resumenVentas()).toEqual({ importe: 110, cantidad: 11, promedio: 10 });
      component.irPagina(1);
      expect(component.resumenVentas().cantidad).toBe(11);
      component.setEstadoFiltro('ANULADA');
      expect(component.resumenVentas()).toEqual({ importe: 0, cantidad: 0, promedio: null });
      component.setEstadoFiltro('');
      queryParams.next(convertToParamMap({ periodo: 'hoy' }));
      expect(component.filtered()).toHaveLength(11);
      queryParams.next(convertToParamMap({ periodo: 'mes' }));
      expect(component.filtered()).toHaveLength(13);
      component.limpiarFiltros();
      expect(component.filtered()).toHaveLength(14);
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith([], expect.objectContaining({
        queryParams: { periodo: null, clienteId: null },
      }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows purchases only for the client linked from the directory', () => {
    component.items.set([VENTA, { ...VENTA, id: 12, clienteId: 2 }, { ...VENTA, id: 13, clienteId: 0 }]);
    queryParams.next(convertToParamMap({ clienteId: '1' }));
    expect(component.filtered().map(venta => venta.id)).toEqual([VENTA.id]);
    expect(component.nombreClienteFiltro()).toBe('Juan');
    expect(component.resumenVentas().importe).toBe(10);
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

    component.setMontoRapido(9.99);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'F2' }));
    expect(ventaMock.registrar).not.toHaveBeenCalled();
    component.setMontoRapido(10);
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

    component.anular(10);
    expect(component.showConfirmAnular()).toBe(true);
    component.doAnular();
    expect(ventaMock.anular).toHaveBeenCalledWith(10);
    expect(component.showConfirmAnular()).toBe(false);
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

  it('finds the visible ticket number and client DNI', () => {
    for (const query of ['#0010', '12345678']) {
      component.onSearch({ target: { value: query } } as unknown as Event);
      expect(component.filtered()).toEqual([VENTA]);
    }
  });

  it('should compute change and require observation for controlled medication', () => {
    const rxMed = { ...MED, id: 2, nombre: 'Amoxicilina', requiereReceta: true };
    component.medicamentos.set([MED, rxMed]);
    component.openCreate();
    component.detallesArray.at(0).patchValue({ medicamentoId: 2, cantidad: 2 });

    expect(component.requiereRecetaEnVenta()).toBe(true);
    component.setMontoRapido(20);
    expect(component.vueltoCalculado()).toBe(10);

    // Sin observación debe bloquear el registro
    component.save();
    expect(ventaMock.registrar).not.toHaveBeenCalled();
    expect(component.error()).toContain('receta médica');

    // Con observación debe registrar
    component.form.patchValue({ observacion: 'Receta #123' });
    component.save();
    expect(ventaMock.registrar).toHaveBeenCalled();

    // Desglose IGV, monto en letras y vuelto en boleta
    expect(component.opGravada(118)).toBe(100);
    expect(component.igv(118)).toBe(18);
    expect(component.numeroALetras(32)).toBe('TREINTA Y DOS CON 00/100 SOLES');
    expect(component.vueltoBoleta(VENTA)).toBe(10);
    expect(component.showDetalle()).toBe(true);
  });

  it('should quick-add medications, step quantities, and compute line subtotals', () => {
    component.openCreate();
    component.agregarRapido(MED);
    expect(component.detallesArray.at(0).value.medicamentoId).toBe(1);
    expect(component.subtotalDetalle(0)).toBe(5);

    component.cambiarCantidad(0, 1);
    expect(component.detallesArray.at(0).value.cantidad).toBe(2);
    expect(component.subtotalDetalle(0)).toBe(10);

    component.onPosSearch({ target: { value: 'para' } } as unknown as Event);
    expect(component.catalogoFiltrado().length).toBe(1);
    component.medicamentos.set([MED, { ...MED, id: 2, categoriaId: 2, categoriaNombre: 'Otra categoría' }]);
    component.categoriaVenta.set('2');
    expect(component.catalogoFiltrado().map(m => m.id)).toEqual([2]);
    expect(component.detallesArray.at(0).value.medicamentoId).toBe(1);

    const detalle = { id: 1, medicamentoId: 1, medicamentoNombre: 'Paracetamol', medicamentoPresentacion: 'Tab',
      cantidad: 8, precioUnitario: 5, subtotal: 40 };
    expect(component.unidadesVendidas({ ...VENTA, detalles: [detalle, { ...detalle, id: 2, cantidad: 3 }] })).toBe(11);
  });
});

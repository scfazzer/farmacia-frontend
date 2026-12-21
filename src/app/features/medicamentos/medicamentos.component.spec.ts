import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MedicamentosComponent } from './medicamentos.component';
import { MedicamentoService } from '../../core/services/medicamento.service';
import { CategoriaService } from '../../core/services/categoria.service';
import { ProveedorService } from '../../core/services/proveedor.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';

const MED = {
  id: 1, nombre: 'Paracetamol', principioActivo: 'Paracetamol', presentacion: 'Tab', concentracion: '500mg',
  precioVenta: 5, precioCompra: 2, stock: 10, stockMinimo: 5, stockBajo: false, fechaVencimiento: '2027-01-01',
  requiereReceta: false, activo: true, categoriaId: 1, categoriaNombre: 'Cat', proveedorId: 1, proveedorNombre: 'Prov',
};

describe('MedicamentosComponent', () => {
  let component: MedicamentosComponent;
  let fixture: ComponentFixture<MedicamentosComponent>;
  let medMock: { listar: jest.Mock; buscar: jest.Mock; stockBajo: jest.Mock; porVencer: jest.Mock; crear: jest.Mock; actualizar: jest.Mock; desactivar: jest.Mock };

  beforeEach(async () => {
    medMock = {
      listar: jest.fn().mockReturnValue(of({ contenido: [MED], paginaActual: 0, totalPaginas: 2, totalElementos: 1, tamanioPagina: 10, esUltimaPagina: false })),
      buscar: jest.fn().mockReturnValue(of({ contenido: [MED], paginaActual: 0, totalPaginas: 1, totalElementos: 1, tamanioPagina: 10, esUltimaPagina: true })),
      stockBajo: jest.fn().mockReturnValue(of([])),
      porVencer: jest.fn().mockReturnValue(of([])),
      crear: jest.fn().mockReturnValue(of(MED)),
      actualizar: jest.fn().mockReturnValue(of(MED)),
      desactivar: jest.fn().mockReturnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [MedicamentosComponent],
      providers: [
        { provide: MedicamentoService, useValue: medMock },
        { provide: CategoriaService, useValue: { listar: () => of([{ id: 1, nombre: 'Cat', descripcion: '' }]) } },
        { provide: ProveedorService, useValue: { listar: () => of([{ id: 1, nombre: 'Prov', ruc: '20100000001', direccion: '', telefono: '', email: '', activo: true }]) } },
        { provide: CatalogoCacheService, useValue: { getCategorias: () => of([{ id: 1, nombre: 'Cat', descripcion: '' }]), getProveedores: () => of([{ id: 1, nombre: 'Prov', ruc: '20100000001', direccion: '', telefono: '', email: '', activo: true }]) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MedicamentosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load, paginate, search and compute stock helpers', () => {
    expect(component.items().length).toBe(1);
    component.ir(1);
    expect(component.pagina()).toBe(1);
    component.ir(-1);
    expect(component.pages().length).toBe(2);

    component.cargar('para');
    expect(medMock.buscar).toHaveBeenCalled();

    component.onSearch({ target: { value: 'para' } } as unknown as Event);
    expect(component.searchTerm()).toBe('para');

    expect(component.stockPct({ ...MED, stockMinimo: 0 })).toBe(100);
    expect(component.stockClass({ ...MED, stock: 1, stockMinimo: 10 })).toBe('danger');
    expect(component.stockClass({ ...MED, stock: 15, stockMinimo: 10 })).toBe('warn');
    expect(component.stockClass({ ...MED, stock: 35, stockMinimo: 10 })).toBe('ok');
    expect(component.diasVencer(new Date(Date.now() + 86400000).toISOString())).toBeGreaterThanOrEqual(1);
  });

  it('should create, edit, handle save errors and delete', () => {
    component.openCreate();
    component.form.patchValue({ nombre: 'Ibu', principioActivo: 'Ibu', precioVenta: 10, stock: 5, categoriaId: 1, proveedorId: 1 });
    component.save();
    expect(medMock.crear).toHaveBeenCalled();

    component.openEdit({ ...MED, fechaVencimiento: component.today });
    component.save();
    expect(medMock.actualizar).toHaveBeenCalled();

    medMock.actualizar.mockReturnValue(throwError(() => ({ error: { mensaje: 'Fallo' } })));
    component.save();
    expect(component.error()).toBe('Fallo');
    component.closeModal();

    component.confirmDelete(1);
    expect(component.showConfirm()).toBe(true);
    component.cancelDelete();
    expect(component.showConfirm()).toBe(false);

    component.confirmDelete(1);
    component.doDelete();
    expect(medMock.desactivar).toHaveBeenCalledWith(1);
  });

  it('rejects out-of-range quantities and unsupported number formats before saving', () => {
    component.openCreate();
    component.form.patchValue({ ...MED, nombre: '   ', stock: '100000', stockMinimo: '1.5',
      precioVenta: '100000,00', precioCompra: '1e2' });

    component.save();

    expect(medMock.crear).not.toHaveBeenCalled();
    for (const field of ['nombre', 'stock', 'stockMinimo', 'precioVenta', 'precioCompra']) {
      expect(component.f[field].invalid).toBe(true);
    }
  });

  it('saves stock and prices at the limit and defaults an empty minimum stock', () => {
    component.openCreate();
    component.form.patchValue({ ...MED, nombre: ' Vitamina B12 ', stock: 99999, stockMinimo: null,
      fechaVencimiento: component.today, precioVenta: 99999.99, precioCompra: 0 });

    component.save();

    expect(medMock.crear).toHaveBeenCalledWith(expect.objectContaining({
      nombre: 'Vitamina B12', stock: 99999, stockMinimo: 5, precioVenta: 99999.99, precioCompra: 0,
      fechaVencimiento: component.today,
    }));
  });

  it('blocks registration when the expiration date has passed', () => {
    component.openCreate();
    component.form.patchValue({ ...MED, fechaVencimiento: '2000-01-01' });

    component.save();

    expect(medMock.crear).not.toHaveBeenCalled();
    expect(component.f['fechaVencimiento'].hasError('vencida')).toBe(true);
  });

  it('combines selected filters and preserves them when paginating', () => {
    medMock.buscar.mockReturnValue(of({ contenido: [MED], totalPaginas: 2, totalElementos: 11 }));
    component.ir(1);
    for (const [label, value] of [['Categoría', '1'], ['Proveedor', '1'], ['Requiere receta', 'false']]) {
      const select: HTMLSelectElement = fixture.nativeElement.querySelector(`select[aria-label="${label}"]`);
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    const filters = { categoriaId: 1, proveedorId: 1, requiereReceta: false };
    expect(component.pagina()).toBe(0);
    expect(medMock.buscar).toHaveBeenLastCalledWith(undefined, 0, 10, filters);
    component.ir(1);
    expect(medMock.buscar).toHaveBeenLastCalledWith(undefined, 1, 10, filters);
  });

  it('sorts inventory by name, stock, price and expiration', () => {
    const other = { ...MED, id: 2, nombre: 'Aspirina', stock: 20, precioVenta: 3, fechaVencimiento: '' };
    component.items.set([MED, other]);

    component.toggleSort('nombre');
    expect(component.sortedItems()).toEqual([other, MED]);
    component.toggleSort('nombre');
    expect(component.sortedItems()).toEqual([MED, other]);
    component.toggleSort('stock');
    expect(component.sortedItems()).toEqual([MED, other]);
    component.toggleSort('precioVenta');
    expect(component.sortedItems()).toEqual([other, MED]);
    component.toggleSort('fechaVencimiento');
    expect(component.sortedItems()).toEqual([MED, other]);
  });

  it('combines stock alerts with inventory filters and paginates only matching medicines', () => {
    const alertas = Array.from({ length: 12 }, (_, i) => ({ ...MED, id: i + 1, stock: 1, stockBajo: true }));
    medMock.stockBajo.mockReturnValue(of([...alertas, { ...MED, id: 25, categoriaId: 2 }]));
    medMock.porVencer.mockReturnValue(of([{ ...MED, id: 40 }]));
    component.categoriaFiltro.set('1');
    component.seleccionarVista('stock-bajo');
    expect(component.total()).toBe(12);
    expect(component.sortedItems()).toHaveLength(10);
    component.ir(1);
    expect(component.sortedItems().map(m => m.id)).toEqual([11, 12]);

    component.seleccionarVista('por-vencer');
    expect(component.pagina()).toBe(0);
    expect(component.sortedItems().map(m => m.id)).toEqual([40]);
    expect(medMock.porVencer).toHaveBeenCalledWith(60);
  });

  it('downloads the inventory CSV and skips an empty export', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const create = jest.fn<string, [Blob]>().mockReturnValue('blob:inventory');
    const revoke = jest.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    try {
      component.items.set([]);
      component.exportCsv();
      expect(create).not.toHaveBeenCalled();

      component.items.set([MED, { ...MED, id: 2, nombre: 'Caja "A"', activo: false, fechaVencimiento: '' }]);
      component.exportCsv();
      const blob = create.mock.calls[0][0];
      const csv = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      expect(csv).toContain('"Caja ""A"""');
      expect(csv).toContain('5.00,"",Inactivo');
      expect(click).toHaveBeenCalledTimes(1);
      expect(revoke).toHaveBeenCalledWith('blob:inventory');
    } finally {
      click.mockRestore();
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });
});

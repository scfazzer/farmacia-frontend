import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ProveedoresComponent } from './proveedores.component';
import { ProveedorService } from '../../core/services/proveedor.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';

describe('ProveedoresComponent', () => {
  let component: ProveedoresComponent;
  let fixture: ComponentFixture<ProveedoresComponent>;
  let svcMock: { listar: jest.Mock; crear: jest.Mock; actualizar: jest.Mock; cambiarEstado: jest.Mock };

  beforeEach(async () => {
    svcMock = {
      listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'FarmaDist', ruc: '20100055948', direccion: 'Av 1', telefono: '999123456', email: 'f@test.com', activo: true }])),
      crear: jest.fn().mockReturnValue(of({})),
      actualizar: jest.fn().mockReturnValue(of({})),
      cambiarEstado: jest.fn().mockReturnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [ProveedoresComponent],
      providers: [
        { provide: ProveedorService, useValue: svcMock },
        { provide: CatalogoCacheService, useValue: { invalidarProveedores: jest.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProveedoresComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load, create, edit, handle error and toggleEstado', () => {
    expect(component.items().length).toBe(1);

    component.openCreate();
    component.form.patchValue({ nombre: 'Nuevo', ruc: '20123456789', email: 'n@test.com' });
    component.form.patchValue({ telefono: '9' });
    component.save();
    expect(svcMock.crear).not.toHaveBeenCalled();
    component.form.patchValue({ telefono: '', email: 'correo-invalido' });
    component.save();
    expect(svcMock.crear).not.toHaveBeenCalled();
    component.form.patchValue({ email: 'n@test.com' });
    component.save();
    expect(svcMock.crear).toHaveBeenCalled();

    component.openEdit(component.items()[0]);
    component.save();
    expect(svcMock.actualizar).toHaveBeenCalled();

    svcMock.actualizar.mockReturnValue(throwError(() => ({ error: { mensaje: 'RUC duplicado' } })));
    component.save();
    expect(component.error()).toBe('RUC duplicado');
    component.closeModal();

    component.toggleEstado(component.items()[0]);
    expect(svcMock.cambiarEstado).toHaveBeenCalledWith(1, false);
  });

  it('paginates sorted and filtered suppliers', () => {
    const proveedor = component.items()[0];
    svcMock.listar.mockReturnValue(of(Array.from({ length: 12 }, (_, i) => ({
      ...proveedor, id: i + 1, nombre: `Proveedor ${i + 1}`, ruc: String(20100055948 - i), activo: i < 11,
    }))));
    component.cargar();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('tbody tr')).toHaveLength(10);
    root.querySelector<HTMLButtonElement>('[aria-label="Página siguiente"]')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2);

    const ordenar = root.querySelector<HTMLSelectElement>('#supplier-sort')!;
    ordenar.value = 'ruc:asc';
    ordenar.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.pagina()).toBe(0);
    expect(component.proveedoresVisibles()[0].id).toBe(12);
    expect(root.querySelector('.supplier-identity .supplier-meta')?.textContent).toContain(component.proveedoresVisibles()[0].ruc);
    const ordenarNombre = root.querySelector<HTMLButtonElement>('th .th-sort')!;
    ordenarNombre.click();
    fixture.detectChanges();
    expect(ordenarNombre.closest('th')?.getAttribute('aria-sort')).toBe('ascending');

    component.cambiarEstadoFiltro('active');
    component.irPagina(1);
    component.toggleEstado(component.proveedoresVisibles()[0]);
    expect(component.pagina()).toBe(0);
    expect(component.totalPaginas()).toBe(1);
  });
});

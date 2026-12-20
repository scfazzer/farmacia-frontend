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
      listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'FarmaDist', ruc: '20100055948', direccion: 'Av 1', telefono: '999', email: 'f@test.com', activo: true }])),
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
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ClientesComponent } from './clientes.component';
import { ClienteService } from '../../core/services/cliente.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';

describe('ClientesComponent', () => {
  let component: ClientesComponent;
  let fixture: ComponentFixture<ClientesComponent>;
  let svcMock: { listar: jest.Mock; crear: jest.Mock; actualizar: jest.Mock; cambiarEstado: jest.Mock };

  beforeEach(async () => {
    svcMock = {
      listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'Juan Pérez', dni: '12345678', telefono: '999', email: 'j@test.com', direccion: 'Lima', fechaNacimiento: '1990-01-01', activo: true }])),
      crear: jest.fn().mockReturnValue(of({})),
      actualizar: jest.fn().mockReturnValue(of({})),
      cambiarEstado: jest.fn().mockReturnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [ClientesComponent],
      providers: [
        { provide: ClienteService, useValue: svcMock },
        { provide: CatalogoCacheService, useValue: { invalidarClientes: jest.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ClientesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load and filter clientes', () => {
    expect(component.filtered().length).toBe(1);
    component.onSearch({ target: { value: '12345678' } } as unknown as Event);
    expect(component.filtered().length).toBe(1);

    component.onSearch({ target: { value: 'no-existe' } } as unknown as Event);
    expect(component.filtered().length).toBe(0);

    component.onSearch({ target: { value: '' } } as unknown as Event);
    expect(component.filtered().length).toBe(1);
  });

  it('should open modals, save create/edit, handle error and toggleEstado', () => {
    component.openCreate();
    expect(component.showModal()).toBe(true);
    component.form.patchValue({ nombre: 'Ana', dni: '87654321', email: 'ana@test.com' });
    component.save();
    expect(svcMock.crear).toHaveBeenCalled();

    component.openEdit(component.items()[0]);
    component.save();
    expect(svcMock.actualizar).toHaveBeenCalled();

    svcMock.actualizar.mockReturnValue(throwError(() => ({ error: { mensaje: 'DNI duplicado' } })));
    component.save();
    expect(component.error()).toBe('DNI duplicado');
    component.closeModal();

    component.toggleEstado(component.items()[0]);
    expect(svcMock.cambiarEstado).toHaveBeenCalledWith(1, false);
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { UsuariosComponent } from './usuarios.component';
import { UsuarioService } from '../../core/services/usuario.service';

describe('UsuariosComponent', () => {
  let component: UsuariosComponent;
  let fixture: ComponentFixture<UsuariosComponent>;
  let svcMock: { listar: jest.Mock; crear: jest.Mock; actualizar: jest.Mock; cambiarEstado: jest.Mock };

  beforeEach(async () => {
    svcMock = {
      listar: jest.fn().mockReturnValue(of([{ id: 1, username: 'admin', nombreCompleto: 'Admin', rol: 'ADMIN', activo: true }])),
      crear: jest.fn().mockReturnValue(of({})),
      actualizar: jest.fn().mockReturnValue(of({})),
      cambiarEstado: jest.fn().mockReturnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [UsuariosComponent],
      providers: [{ provide: UsuarioService, useValue: svcMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(UsuariosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load, create, edit without password, handle error and toggleEstado', () => {
    expect(component.items().length).toBe(1);

    component.openCreate();
    component.form.patchValue({ username: 'emp2', password: 'password1', nombreCompleto: 'Emp 2', rol: 'EMPLEADO' });
    component.save();
    expect(svcMock.crear).toHaveBeenCalled();

    component.openEdit(component.items()[0]);
    component.save();
    expect(svcMock.actualizar).toHaveBeenCalledWith(1, expect.not.objectContaining({ password: '' }));

    svcMock.actualizar.mockReturnValue(throwError(() => ({ error: { mensaje: 'Error' } })));
    component.save();
    expect(component.error()).toBe('Error');
    component.closeModal();

    component.toggleEstado(component.items()[0]);
    expect(svcMock.cambiarEstado).toHaveBeenCalledWith(1, false);
  });
});

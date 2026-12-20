import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CategoriasComponent } from './categorias.component';
import { CategoriaService } from '../../core/services/categoria.service';
import { CatalogoCacheService } from '../../core/services/catalogo-cache.service';

describe('CategoriasComponent', () => {
  let component: CategoriasComponent;
  let fixture: ComponentFixture<CategoriasComponent>;
  let svcMock: { listar: jest.Mock; crear: jest.Mock; actualizar: jest.Mock };

  beforeEach(async () => {
    svcMock = {
      listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'Analgésicos', descripcion: 'Dolor' }])),
      crear: jest.fn().mockReturnValue(of({ id: 2, nombre: 'Antibióticos', descripcion: '' })),
      actualizar: jest.fn().mockReturnValue(of({ id: 1, nombre: 'Editado', descripcion: '' })),
    };

    await TestBed.configureTestingModule({
      imports: [CategoriasComponent],
      providers: [
        provideRouter([]),
        { provide: CategoriaService, useValue: svcMock },
        { provide: CatalogoCacheService, useValue: { invalidarCategorias: jest.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CategoriasComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load items and open create/edit modals', () => {
    expect(component.items().length).toBe(1);
    component.openCreate();
    expect(component.showModal()).toBe(true);
    expect(component.editingId()).toBeNull();

    component.openEdit(component.items()[0]);
    expect(component.editingId()).toBe(1);
    component.closeModal();
    expect(component.showModal()).toBe(false);
  });

  it('should save create, edit and handle error', () => {
    component.openCreate();
    component.form.patchValue({ nombre: 'Nueva', descripcion: 'Desc' });
    component.save();
    expect(svcMock.crear).toHaveBeenCalled();

    component.openEdit({ id: 1, nombre: 'Edit', descripcion: 'D' });
    component.save();
    expect(svcMock.actualizar).toHaveBeenCalled();

    svcMock.actualizar.mockReturnValue(throwError(() => ({ error: { mensaje: 'Duplicado' } })));
    component.save();
    expect(component.error()).toBe('Duplicado');
  });

  it('finds categories without accents and links to the matching inventory filter', () => {
    component.items.set([
      { id: 1, nombre: 'Analgésicos', descripcion: 'Dolor' },
      { id: 2, nombre: 'Antisépticos', descripcion: 'Desinfección' }
    ]);
    component.searchTerm.set('desinfeccion');
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('.category-inventory');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/medicamentos?categoriaId=2');
  });
});

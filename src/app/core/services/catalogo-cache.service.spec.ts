import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CatalogoCacheService } from './catalogo-cache.service';
import { CategoriaService } from './categoria.service';
import { ProveedorService } from './proveedor.service';
import { ClienteService } from './cliente.service';

describe('CatalogoCacheService', () => {
  let service: CatalogoCacheService;
  let catMock: { listar: jest.Mock };
  let provMock: { listar: jest.Mock };
  let cliMock: { listar: jest.Mock };

  beforeEach(() => {
    catMock = { listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'Analgésicos', descripcion: '' }])) };
    provMock = { listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'FarmaDist', ruc: '20100000001', direccion: '', telefono: '', email: '', activo: true }])) };
    cliMock = { listar: jest.fn().mockReturnValue(of([{ id: 1, nombre: 'Ana', dni: '12345678', telefono: '', email: '', direccion: '', fechaNacimiento: '', activo: true }])) };

    TestBed.configureTestingModule({
      providers: [
        CatalogoCacheService,
        { provide: CategoriaService, useValue: catMock },
        { provide: ProveedorService, useValue: provMock },
        { provide: ClienteService, useValue: cliMock },
      ],
    });

    service = TestBed.inject(CatalogoCacheService);
  });

  it('caches categorias, proveedores and clientes until invalidated or forced', () => {
    service.getCategorias().subscribe();
    service.getCategorias().subscribe();
    expect(catMock.listar).toHaveBeenCalledTimes(1);

    service.invalidarCategorias();
    service.getCategorias().subscribe();
    expect(catMock.listar).toHaveBeenCalledTimes(2);

    service.getProveedores().subscribe();
    service.getProveedores().subscribe();
    expect(provMock.listar).toHaveBeenCalledTimes(1);

    service.getProveedores(true).subscribe();
    expect(provMock.listar).toHaveBeenCalledTimes(2);

    service.getClientes().subscribe();
    service.getClientes().subscribe();
    expect(cliMock.listar).toHaveBeenCalledTimes(1);

    service.invalidarTodo();
    service.getClientes().subscribe();
    expect(cliMock.listar).toHaveBeenCalledTimes(2);
  });
});

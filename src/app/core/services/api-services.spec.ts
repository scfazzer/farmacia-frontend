import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { CategoriaService } from './categoria.service';
import { ClienteService } from './cliente.service';
import { DashboardService } from './dashboard.service';
import { MedicamentoService } from './medicamento.service';
import { ProveedorService } from './proveedor.service';
import { UsuarioService } from './usuario.service';
import { VentaService } from './venta.service';
import { environment } from '../../../environments/environment';

describe('API Services', () => {
  let httpMock: HttpTestingController;
  const base = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('CategoriaService CRUD', () => {
    const svc = TestBed.inject(CategoriaService);
    svc.listar().subscribe();
    httpMock.expectOne(`${base}/categorias`).flush([]);
    svc.crear({ nombre: 'A', descripcion: 'B' }).subscribe();
    httpMock.expectOne(`${base}/categorias`).flush({});
    svc.actualizar(1, { nombre: 'A', descripcion: 'B' }).subscribe();
    httpMock.expectOne(`${base}/categorias/1`).flush({});
    svc.eliminar(1).subscribe();
    httpMock.expectOne(`${base}/categorias/1`).flush({});
  });

  it('ClienteService CRUD', () => {
    const svc = TestBed.inject(ClienteService);
    svc.listar().subscribe();
    httpMock.expectOne(`${base}/clientes`).flush([]);
    svc.buscar('Ana').subscribe();
    httpMock.expectOne(`${base}/clientes/buscar?nombre=Ana`).flush([]);
    svc.buscarPorDni('12345678').subscribe();
    httpMock.expectOne(`${base}/clientes/dni/12345678`).flush({});
    svc.crear({} as never).subscribe();
    httpMock.expectOne(`${base}/clientes`).flush({});
    svc.actualizar(1, {} as never).subscribe();
    httpMock.expectOne(`${base}/clientes/1`).flush({});
    svc.cambiarEstado(1, true).subscribe();
    httpMock.expectOne(`${base}/clientes/1/estado?activo=true`).flush({});
  });

  it('DashboardService queries', () => {
    const svc = TestBed.inject(DashboardService);
    svc.getResumen().subscribe();
    httpMock.expectOne(`${base}/dashboard`).flush({});
    svc.getStockBajo().subscribe();
    httpMock.expectOne(`${base}/medicamentos/stock-bajo`).flush([]);
    svc.getPorVencer(15).subscribe();
    httpMock.expectOne(`${base}/medicamentos/por-vencer?dias=15`).flush([]);
  });

  it('MedicamentoService CRUD', () => {
    const svc = TestBed.inject(MedicamentoService);
    svc.listar(0, 10).subscribe();
    httpMock.expectOne(`${base}/medicamentos?pagina=0&tamanio=10`).flush({});
    svc.buscar('para', 0, 10).subscribe();
    httpMock.expectOne(`${base}/medicamentos/buscar?q=para&pagina=0&tamanio=10`).flush({});
    svc.stockBajo().subscribe();
    httpMock.expectOne(`${base}/medicamentos/stock-bajo`).flush([]);
    svc.porVencer(30).subscribe();
    httpMock.expectOne(`${base}/medicamentos/por-vencer?dias=30`).flush([]);
    svc.crear({} as never).subscribe();
    httpMock.expectOne(`${base}/medicamentos`).flush({});
    svc.actualizar(2, {} as never).subscribe();
    httpMock.expectOne(`${base}/medicamentos/2`).flush({});
    svc.desactivar(2).subscribe();
    httpMock.expectOne(`${base}/medicamentos/2`).flush({});
  });

  it('ProveedorService CRUD', () => {
    const svc = TestBed.inject(ProveedorService);
    svc.listar().subscribe();
    httpMock.expectOne(`${base}/proveedores`).flush([]);
    svc.crear({} as never).subscribe();
    httpMock.expectOne(`${base}/proveedores`).flush({});
    svc.actualizar(3, {} as never).subscribe();
    httpMock.expectOne(`${base}/proveedores/3`).flush({});
    svc.cambiarEstado(3, false).subscribe();
    httpMock.expectOne(`${base}/proveedores/3/estado?activo=false`).flush({});
  });

  it('UsuarioService CRUD', () => {
    const svc = TestBed.inject(UsuarioService);
    svc.listar().subscribe();
    httpMock.expectOne(`${base}/usuarios`).flush([]);
    svc.crear({} as never).subscribe();
    httpMock.expectOne(`${base}/usuarios`).flush({});
    svc.actualizar(4, {} as never).subscribe();
    httpMock.expectOne(`${base}/usuarios/4`).flush({});
    svc.cambiarEstado(4, true).subscribe();
    httpMock.expectOne(`${base}/usuarios/4/estado?activo=true`).flush({});
  });

  it('VentaService CRUD', () => {
    const svc = TestBed.inject(VentaService);
    svc.listar().subscribe();
    httpMock.expectOne(`${base}/ventas`).flush([]);
    svc.obtener(5).subscribe();
    httpMock.expectOne(`${base}/ventas/5`).flush({});
    svc.registrar({ detalles: [] }).subscribe();
    httpMock.expectOne(`${base}/ventas`).flush({});
    svc.anular(5).subscribe();
    httpMock.expectOne(`${base}/ventas/5/anular`).flush({});
  });
});

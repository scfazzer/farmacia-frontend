import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MedicamentoComboboxComponent } from './medicamento-combobox.component';
import { MedicamentoResponse } from '../../../core/services/medicamento.service';

const MOCK_MEDS: MedicamentoResponse[] = [
  { id: 1, nombre: 'Paracetamol 500mg', principioActivo: 'Paracetamol', presentacion: 'Tabletas', concentracion: '500mg', precioVenta: 5, precioCompra: 2, stock: 20, stockMinimo: 5, stockBajo: false, fechaVencimiento: '2027-01-01', requiereReceta: false, activo: true, categoriaId: 1, categoriaNombre: 'Analgésicos', proveedorId: 1, proveedorNombre: 'Prov' },
  { id: 2, nombre: 'Ibuprofeno 400mg', principioActivo: 'Ibuprofeno', presentacion: 'Cápsulas', concentracion: '400mg', precioVenta: 8, precioCompra: 3, stock: 0, stockMinimo: 5, stockBajo: true, fechaVencimiento: '2027-01-01', requiereReceta: true, activo: true, categoriaId: 1, categoriaNombre: 'Analgésicos', proveedorId: 1, proveedorNombre: 'Prov' },
];

describe('MedicamentoComboboxComponent', () => {
  let component: MedicamentoComboboxComponent;
  let fixture: ComponentFixture<MedicamentoComboboxComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MedicamentoComboboxComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MedicamentoComboboxComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('medicamentos', MOCK_MEDS);
    fixture.detectChanges();
  });

  it('should filter, writeValue, focus, input and select', () => {
    const onChange = jest.fn();
    const onTouched = jest.fn();
    component.registerOnChange(onChange);
    component.registerOnTouched(onTouched);

    component.writeValue(1);
    expect(component.selectedMed()?.nombre).toBe('Paracetamol 500mg');

    component.onFocus();
    expect(component.open()).toBe(true);
    expect(component.query()).toBe('');

    component.onInput('ibu');
    expect(component.results().length).toBe(1);
    expect(component.results()[0].id).toBe(2);

    component.onInput('');
    expect(onChange).toHaveBeenCalledWith(null);

    component.setDisabledState(true);
    component.onFocus();
    expect(component.disabled()).toBe(true);
  });
});

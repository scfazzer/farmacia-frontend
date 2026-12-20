import { Component, Input, OnChanges } from '@angular/core';
import { LucideAngularModule, Package } from 'lucide-angular';

@Component({
  selector: 'app-medicamento-miniatura',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    @if (imagenUrl && !fallo) {
      <img [src]="imagenUrl" alt="" title="Imagen referencial" width="36" height="36" loading="lazy"
        decoding="async" referrerpolicy="no-referrer" (error)="fallo = true">
    } @else {
      <lucide-icon [img]="Package" [size]="17" aria-hidden="true" />
    }
  `,
  styles: [`
    :host {
      display: grid;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      place-items: center;
      width: var(--miniatura-size, 36px);
      height: var(--miniatura-size, 36px);
      flex: 0 0 var(--miniatura-size, 36px);
      padding: 2px;
      overflow: hidden;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      background: var(--surface-soft, transparent);
      color: var(--text-secondary);
    }

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
      object-position: center;
    }
  `],
})
export class MedicamentoMiniaturaComponent implements OnChanges {
  @Input() imagenUrl?: string | null;

  readonly Package = Package;
  fallo = false;

  ngOnChanges(): void {
    this.fallo = false;
  }
}

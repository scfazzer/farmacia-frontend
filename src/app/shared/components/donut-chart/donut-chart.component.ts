import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface DonutSegment {
  label: string;
  value: number;
  colorVar: string;
}

interface RenderedSegment extends DonutSegment {
  pct: number;
  dashArray: string;
  dashOffset: number;
}

@Component({
  selector: 'app-donut-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  templateUrl: './donut-chart.component.html',
  styleUrls: ['./donut-chart.component.css']
})
export class DonutChartComponent {
  segments = input.required<DonutSegment[]>();
  centerLabel = input<string>('');
  centerValue = input<string>('');
  size = input<number>(120);

  private readonly radius = 40;
  private readonly circumference = 2 * Math.PI * this.radius;

  total = computed(() => this.segments().reduce((sum, s) => sum + s.value, 0));

  renderedSegments = computed<RenderedSegment[]>(() => {
    const total = this.total();
    if (total === 0) return [];

    let offsetAcc = 0;
    return this.segments()
      .filter(s => s.value > 0)
      .map(s => {
        const pct = s.value / total;
        const dashLength = pct * this.circumference;
        const dashArray = `${dashLength} ${this.circumference - dashLength}`;
        const dashOffset = -offsetAcc;
        offsetAcc += dashLength;
        return { ...s, pct, dashArray, dashOffset };
      });
  });

  viewBoxSize = 100;
  get r() { return this.radius; }
}

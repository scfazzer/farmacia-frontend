import { TestBed } from '@angular/core/testing';
import { DonutChartComponent } from './donut-chart.component';

describe('DonutChartComponent', () => {
  it('renders only positive segments and positions them end to end', () => {
    const fixture = TestBed.createComponent(DonutChartComponent);
    fixture.componentRef.setInput('segments', []);
    fixture.detectChanges();
    expect(fixture.componentInstance.total()).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('.donut-segment')).toHaveLength(0);

    fixture.componentRef.setInput('segments', [
      { label: 'Saludable', value: 3, colorVar: 'var(--accent)' },
      { label: 'Por vencer', value: 0, colorVar: 'var(--warning)' },
      { label: 'Stock crítico', value: 1, colorVar: 'var(--danger)' },
    ]);
    fixture.componentRef.setInput('centerValue', '4');
    fixture.detectChanges();

    const segments = fixture.componentInstance.renderedSegments();
    expect(segments.map(segment => segment.pct)).toEqual([0.75, 0.25]);
    expect(segments[1].dashOffset).toBeCloseTo(-0.75 * 2 * Math.PI * 40);
    expect(fixture.nativeElement.querySelectorAll('.donut-segment')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('.donut-center-value').textContent).toBe('4');
  });
});

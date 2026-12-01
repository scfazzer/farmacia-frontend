import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavIconComponent, NavIconName } from './nav-icon.component';

describe('NavIconComponent', () => {
  let fixture: ComponentFixture<NavIconComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavIconComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(NavIconComponent);
  });

  const icons: NavIconName[] = ['home', 'pill', 'users', 'cart', 'box', 'truck', 'shield', 'collapse'];

  it.each(icons)('should render %s icon', (icon) => {
    fixture.componentRef.setInput('name', icon);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('svg')).toBeTruthy();
  });
});

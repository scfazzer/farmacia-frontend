import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import {
  LucideAngularModule,
  LayoutDashboard,
  Pill,
  Users,
  ShoppingCart,
  Boxes,
  Truck,
  ShieldCheck,
  PanelLeftClose
} from "lucide-angular";

export type NavIconName = "home" | "pill" | "users" | "cart" | "box" | "truck" | "shield" | "collapse";

@Component({
  selector: "app-nav-icon",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideAngularModule],
  template: `
    @switch (name()) {
      @case ("home")     { <lucide-icon [img]="LayoutDashboard" [size]="18" [strokeWidth]="1.85" /> }
      @case ("pill")     { <lucide-icon [img]="Pill" [size]="18" [strokeWidth]="1.85" /> }
      @case ("users")    { <lucide-icon [img]="Users" [size]="18" [strokeWidth]="1.85" /> }
      @case ("cart")     { <lucide-icon [img]="ShoppingCart" [size]="18" [strokeWidth]="1.85" /> }
      @case ("box")      { <lucide-icon [img]="Boxes" [size]="18" [strokeWidth]="1.85" /> }
      @case ("truck")    { <lucide-icon [img]="Truck" [size]="18" [strokeWidth]="1.85" /> }
      @case ("shield")   { <lucide-icon [img]="ShieldCheck" [size]="18" [strokeWidth]="1.85" /> }
      @case ("collapse") { <lucide-icon [img]="PanelLeftClose" [size]="18" [strokeWidth]="1.85" /> }
    }
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 0;
    }
  `]
})
export class NavIconComponent {
  name = input.required<NavIconName>();

  readonly LayoutDashboard = LayoutDashboard;
  readonly Pill = Pill;
  readonly Users = Users;
  readonly ShoppingCart = ShoppingCart;
  readonly Boxes = Boxes;
  readonly Truck = Truck;
  readonly ShieldCheck = ShieldCheck;
  readonly PanelLeftClose = PanelLeftClose;
}

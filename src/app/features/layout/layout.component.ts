import { Component, signal, HostListener, computed, inject } from "@angular/core";
import { NavigationEnd, Router, RouterOutlet, RouterLink, RouterLinkActive } from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import { NgTemplateOutlet } from "@angular/common";
import { A11yModule } from "@angular/cdk/a11y";
import { ChevronRight, LogIn, LogOut, LucideAngularModule, Menu, Plus, X } from "lucide-angular";
import { filter, map } from "rxjs";
import { AuthService } from "../../core/services/auth.service";
import { KeycloakService } from "../../core/services/keycloak.service";
import { environment } from "../../../environments/environment";
import { NavIconComponent, NavIconName } from "../../shared/components/nav-icon/nav-icon.component";

interface NavItem {
  icon: NavIconName;
  label: string;
  route: string;
  adminOnly?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const SIDEBAR_STORAGE_KEY = "saludplus.sidebar.collapsed";

function readStoredCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

@Component({
  selector: "app-layout",
  standalone: true,
  imports: [NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive, NavIconComponent, A11yModule, LucideAngularModule],
  templateUrl: "./layout.component.html",
  styleUrls: ["./layout.component.css"]
})
export class LayoutComponent {
  readonly auth = inject(AuthService);
  readonly keycloak = inject(KeycloakService);
  readonly keycloakEnabled = environment.keycloak.enabled;
  readonly ChevronRight = ChevronRight;
  readonly LogIn = LogIn;
  readonly LogOut = LogOut;
  readonly Menu = Menu;
  readonly Plus = Plus;
  readonly X = X;
  private readonly router = inject(Router);
  private readonly currentUrl = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects)
  ), { initialValue: this.router.url });

  mobileMenuOpen = signal(false);
  collapsed = signal(readStoredCollapsed());

  readonly navGroups: NavGroup[] = [
    {
      label: "Operación",
      items: [
        { icon: "home", label: "Dashboard", route: "/dashboard" },
        { icon: "cart", label: "Ventas", route: "/ventas" },
        { icon: "users", label: "Clientes", route: "/clientes" },
      ]
    },
    {
      label: "Inventario",
      items: [
        { icon: "pill", label: "Medicamentos", route: "/medicamentos" },
        { icon: "box", label: "Categorías", route: "/categorias" },
        { icon: "truck", label: "Proveedores", route: "/proveedores" },
      ]
    },
    {
      label: "Administración",
      items: [
        { icon: "users", label: "Usuarios", route: "/usuarios", adminOnly: true },
        { icon: "shield", label: "Seguridad Keycloak", route: "/security-demo" },
      ]
    }
  ];

  isKeycloakUser = computed(() => this.keycloak.isAuthenticated());

  displayUser = computed(() => {
    if (this.keycloak.isAuthenticated()) {
      const kcUser = this.keycloak.currentUser();
      return {
        username: kcUser?.username || this.keycloak.getUsername(),
        nombreCompleto: kcUser?.fullName || this.keycloak.getFullName() || 'Usuario Keycloak',
        rol: this.keycloak.isAdmin() ? 'ADMIN' : (this.keycloak.isEmpleado() ? 'EMPLEADO' : 'USER'),
        isKeycloak: true
      };
    }
    const localUser = this.auth.currentUser();
    if (localUser) {
      return {
        username: localUser.username,
        nombreCompleto: localUser.nombreCompleto,
        rol: localUser.rol,
        isKeycloak: false
      };
    }
    return null;
  });

  isAdmin = computed(() => this.keycloak.isAdmin() || this.auth.isAdmin());

  visibleGroups = computed(() => {
    const admin = this.isAdmin();
    return this.navGroups
      .map(group => ({
        ...group,
        items: group.items.filter(item =>
          (!item.adminOnly || admin) && (this.keycloakEnabled || item.route !== '/security-demo')
        )
      }))
      .filter(group => group.items.length > 0);
  });

  visibleNavFlat = computed(() => this.visibleGroups().flatMap(g => g.items));

  readonly currentSection = computed(() => {
    const path = this.currentUrl().split(/[?#]/, 1)[0];
    for (const group of this.visibleGroups()) {
      const item = group.items.find(item => item.route === path || path.startsWith(item.route + '/'));
      if (item) return { group: group.label, label: item.label };
    }
    return null;
  });

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase() || 'U';
  }

  roleLabel(role: string): string {
    if (role === 'ADMIN') return 'Administrador';
    if (role === 'EMPLEADO') return 'Empleado';
    return role === 'USER' ? 'Usuario' : role;
  }

  toggleCollapsed() {
    const next = !this.collapsed();
    this.collapsed.set(next);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {}
  }

  handleLogout() {
    if (this.keycloak.isAuthenticated()) {
      void this.keycloak.logout();
    } else {
      this.auth.logout();
    }
  }

  handleLoginSSO() {
    void this.keycloak.login();
  }

  @HostListener("document:keydown.escape")
  closeMobile() { this.mobileMenuOpen.set(false); }

  @HostListener("window:resize")
  closeMobileOnDesktop(): void {
    if (this.mobileMenuOpen() && window.innerWidth > 900) this.closeMobile();
  }
}

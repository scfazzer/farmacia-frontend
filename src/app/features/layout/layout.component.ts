import { Component, signal, HostListener, computed, inject } from "@angular/core";
import { RouterOutlet, RouterLink, RouterLinkActive } from "@angular/router";
import { CommonModule } from "@angular/common";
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
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, NavIconComponent],
  templateUrl: "./layout.component.html",
  styleUrls: ["./layout.component.css"]
})
export class LayoutComponent {
  readonly auth = inject(AuthService);
  readonly keycloak = inject(KeycloakService);
  readonly keycloakEnabled = environment.keycloak.enabled;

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
      label: "Administración & Seguridad",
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
}

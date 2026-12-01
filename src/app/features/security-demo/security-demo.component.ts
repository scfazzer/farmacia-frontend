import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { KeycloakService } from '../../core/services/keycloak.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-security-demo',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './security-demo.component.html',
  styleUrls: ['./security-demo.component.css']
})
export class SecurityDemoComponent {
  readonly keycloakService = inject(KeycloakService);
  private readonly http = inject(HttpClient);

  readonly apiUrl = environment.apiUrl;

  testResponse = signal<any>(null);
  testStatus = signal<number | null>(null);
  loading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  login(): void {
    void this.keycloakService.login();
  }

  logout(): void {
    void this.keycloakService.logout();
  }

  async refreshToken(): Promise<void> {
    this.loading.set(true);
    const refreshed = await this.keycloakService.updateToken(-1); // Forzar actualización
    this.loading.set(false);
    if (refreshed) {
      alert('Token de Keycloak refrescado con éxito.');
    } else {
      alert('No se pudo refrescar el token o la sesión no es válida.');
    }
  }

  callEndpoint(endpoint: string): void {
    this.loading.set(true);
    this.testResponse.set(null);
    this.testStatus.set(null);
    this.errorMessage.set(null);

    this.http.get(`${this.apiUrl}/demo/${endpoint}`, { observe: 'response' }).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.testStatus.set(res.status);
        this.testResponse.set(res.body);
      },
      error: (err) => {
        this.loading.set(false);
        this.testStatus.set(err.status);
        this.testResponse.set(err.error || { error: err.message, status: err.status });
        this.errorMessage.set(`Error HTTP ${err.status}: ${err.statusText || 'Petición rechazada'}`);
      }
    });
  }
}

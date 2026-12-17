import type {
  AuthSession,
  AuthStatusResponse,
  Driver,
  FleetDocument,
  FleetStatePayload,
  FuelRecord,
  MaintenanceRecord,
  UserAccount,
  UserRole,
  Vehicle,
  VehicleTrackingState,
} from '../types/svms';

/**
 * REST API Client designed to match both the local Express server
 * and a production Java 21 / Spring Boot 3 + MySQL REST backend.
 * Auth token is held strictly in JS memory rather than localStorage.
 */
class SvmsApiClient {
  private token: string | null = null;

  public setToken(token: string | null): void {
    this.token = token;
  }

  public getToken(): string | null {
    return this.token;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const res = await fetch(path, {
      ...options,
      headers,
    });

    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  public getAuthStatus(): Promise<AuthStatusResponse> {
    return this.request<AuthStatusResponse>('/api/auth/status');
  }

  public claimAdmin(password: string): Promise<AuthSession> {
    return this.request<AuthSession>('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  }

  public login(payload: { email: string; password: string; role?: UserRole }): Promise<AuthSession> {
    return this.request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public demoPreviewLogin(role: 'owner' | 'driver'): Promise<AuthSession> {
    return this.request<AuthSession>('/api/auth/demo-preview', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
  }

  public register(payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'owner' | 'driver';
  }): Promise<AuthSession> {
    return this.request<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public requestPasswordReset(email: string): Promise<{ message: string; simulatedResetCode: string }> {
    return this.request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  public confirmPasswordReset(payload: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    return this.request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public fetchFleetState(): Promise<FleetStatePayload> {
    return this.request<FleetStatePayload>('/api/fleet');
  }

  public createVehicle(payload: Partial<Vehicle>): Promise<{ vehicle: Vehicle }> {
    return this.request('/api/vehicles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public updateVehicle(id: string, payload: Partial<Vehicle>): Promise<{ vehicle: Vehicle }> {
    return this.request(`/api/vehicles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  public deleteVehicle(id: string): Promise<{ ok: boolean }> {
    return this.request(`/api/vehicles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public createDriver(payload: Partial<Driver>): Promise<{ driver: Driver }> {
    return this.request('/api/drivers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public updateDriver(id: string, payload: Partial<Driver>): Promise<{ driver: Driver }> {
    return this.request(`/api/drivers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  public deleteDriver(id: string): Promise<{ ok: boolean }> {
    return this.request(`/api/drivers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public createFuelRecord(payload: Partial<FuelRecord>): Promise<{ fuelRecord: FuelRecord }> {
    return this.request('/api/fuel', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public deleteFuelRecord(id: string): Promise<{ ok: boolean }> {
    return this.request(`/api/fuel/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public createMaintenanceRecord(payload: Partial<MaintenanceRecord>): Promise<{ maintenanceRecord: MaintenanceRecord }> {
    return this.request('/api/maintenance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public updateMaintenanceRecord(
    id: string,
    payload: Partial<MaintenanceRecord>
  ): Promise<{ maintenanceRecord: MaintenanceRecord }> {
    return this.request(`/api/maintenance/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  public deleteMaintenanceRecord(id: string): Promise<{ ok: boolean }> {
    return this.request(`/api/maintenance/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public createDocument(payload: Partial<FleetDocument>): Promise<{ document: FleetDocument }> {
    return this.request('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public deleteDocument(id: string): Promise<{ ok: boolean }> {
    return this.request(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  public markAllNotificationsRead(): Promise<{ ok: boolean }> {
    return this.request('/api/notifications/mark-all-read', { method: 'POST' });
  }

  public markNotificationRead(id: string): Promise<{ ok: boolean }> {
    return this.request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
  }

  public updateMyProfile(payload: {
    name?: string;
    email?: string;
    phone?: string;
    newPassword?: string;
  }): Promise<{ user: UserAccount }> {
    return this.request('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  public updateAdminUser(
    id: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      status?: UserAccount['status'];
      role?: UserRole;
    }
  ): Promise<{ user: UserAccount }> {
    return this.request(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  public updateVehicleTracking(
    vehicleId: string,
    payload: {
      lat?: number;
      lng?: number;
      lastLocationName?: string;
      address?: string;
      destinationName?: string;
      destinationLatLng?: { lat: number; lng: number };
    }
  ): Promise<{ tracking: VehicleTrackingState }> {
    return this.request(`/api/tracking/${encodeURIComponent(vehicleId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
}

export const apiClient = new SvmsApiClient();

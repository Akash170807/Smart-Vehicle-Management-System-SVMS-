import type {
  DocumentStatus,
  Driver,
  FleetDocument,
  FuelRecord,
  MaintenanceRecord,
  Vehicle,
  VehicleHealth,
} from '../types/svms';

export const REFERENCE_TODAY = '2026-12-17';

export function daysUntil(dateStr: string, fromDate = REFERENCE_TODAY): number {
  if (!dateStr) return 999;
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`).getTime();
  const base = new Date(`${fromDate.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((target - base) / (1000 * 60 * 60 * 24));
}

export function getExpiryStatus(expiryDate: string): DocumentStatus {
  const diff = daysUntil(expiryDate);
  if (diff < 0) return 'Expired';
  if (diff <= 30) return 'Expiring Soon';
  return 'Valid';
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCompactCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function computeVehicleHealth(
  vehicle: Vehicle,
  maintenanceRecords: MaintenanceRecord[],
  documents: FleetDocument[]
): { health: VehicleHealth; reasons: string[] } {
  const reasons: string[] = [];
  let penalty = 0;

  if (vehicle.status === 'Maintenance') {
    penalty += 2;
    reasons.push('Currently in active workshop service');
  }

  if (daysUntil(vehicle.insuranceExpiryDate) < 0) {
    penalty += 2;
    reasons.push('Insurance policy expired');
  } else if (daysUntil(vehicle.insuranceExpiryDate) <= 30) {
    penalty += 1;
    reasons.push('Insurance renewal due within 30 days');
  }

  if (daysUntil(vehicle.registrationExpiryDate) < 0) {
    penalty += 2;
    reasons.push('Vehicle registration expired');
  } else if (daysUntil(vehicle.registrationExpiryDate) <= 30) {
    penalty += 1;
    reasons.push('Registration expiring soon');
  }

  const vehDocs = documents.filter((d) => d.relatedType === 'vehicle' && d.relatedId === vehicle.id);
  for (const doc of vehDocs) {
    const st = getExpiryStatus(doc.expiryDate);
    if (st === 'Expired') {
      penalty += 2;
      reasons.push(`${doc.docType} expired`);
    } else if (st === 'Expiring Soon') {
      penalty += 1;
      reasons.push(`${doc.docType} expiring soon`);
    }
  }

  const vehMaint = maintenanceRecords.filter((m) => m.vehicleId === vehicle.id);
  const hasOverdueService = vehMaint.some(
    (m) => m.status === 'Completed' && daysUntil(m.nextServiceDate) < 0
  );
  const hasDueSoonService = vehMaint.some(
    (m) => m.status !== 'In Progress' && daysUntil(m.nextServiceDate) >= 0 && daysUntil(m.nextServiceDate) <= 21
  );

  if (hasOverdueService) {
    penalty += 2;
    reasons.push('Periodic servicing overdue');
  } else if (hasDueSoonService) {
    penalty += 1;
    reasons.push('Upcoming service due within 21 days');
  }

  if (vehicle.odometer > 100000) {
    penalty += 1;
    reasons.push('High odometer mileage (>100,000 km)');
  }

  if (penalty >= 3) return { health: 'Needs Attention', reasons };
  if (penalty >= 1) return { health: 'Average', reasons };
  return { health: 'Good', reasons: ['All compliance & service intervals nominal'] };
}

export interface ServiceReminderItem {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  vehicleName: string;
  serviceType: string;
  dueDate: string;
  daysRemaining: number;
  urgency: 'Overdue' | 'Due Soon' | 'Scheduled';
}

export function getSmartServiceReminders(
  vehicles: Vehicle[],
  maintenanceRecords: MaintenanceRecord[]
): ServiceReminderItem[] {
  const reminders: ServiceReminderItem[] = [];

  for (const rec of maintenanceRecords) {
    const veh = vehicles.find((v) => v.id === rec.vehicleId);
    if (!veh) continue;

    if (rec.status === 'Scheduled') {
      const diff = daysUntil(rec.serviceDate);
      if (diff <= 30) {
        reminders.push({
          id: `rem-sched-${rec.id}`,
          vehicleId: veh.id,
          vehicleNumber: veh.registrationNumber,
          vehicleName: veh.name,
          serviceType: rec.serviceType,
          dueDate: rec.serviceDate,
          daysRemaining: diff,
          urgency: diff < 0 ? 'Overdue' : 'Scheduled',
        });
      }
    } else if (rec.status === 'Completed' && rec.nextServiceDate) {
      const diff = daysUntil(rec.nextServiceDate);
      if (diff <= 30) {
        reminders.push({
          id: `rem-next-${rec.id}`,
          vehicleId: veh.id,
          vehicleNumber: veh.registrationNumber,
          vehicleName: veh.name,
          serviceType: `Follow-up: ${rec.serviceType}`,
          dueDate: rec.nextServiceDate,
          daysRemaining: diff,
          urgency: diff < 0 ? 'Overdue' : 'Due Soon',
        });
      }
    }
  }

  return reminders.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function aggregateMonthlyExpenses(
  fuelRecords: FuelRecord[],
  maintenanceRecords: MaintenanceRecord[]
): Array<{ month: string; label: string; fuel: number; maintenance: number; total: number }> {
  const months = [
    { key: '2026-07', label: 'Jul' },
    { key: '2026-08', label: 'Aug' },
    { key: '2026-09', label: 'Sep' },
    { key: '2026-10', label: 'Oct' },
    { key: '2026-11', label: 'Nov' },
    { key: '2026-12', label: 'Dec' },
  ];

  return months.map((m) => {
    const fuel = fuelRecords
      .filter((f) => f.date.startsWith(m.key))
      .reduce((acc, cur) => acc + cur.totalAmount, 0);
    const maintenance = maintenanceRecords
      .filter((r) => r.serviceDate.startsWith(m.key))
      .reduce((acc, cur) => acc + cur.cost, 0);
    return {
      month: m.key,
      label: m.label,
      fuel: Number(fuel.toFixed(2)),
      maintenance: Number(maintenance.toFixed(2)),
      total: Number((fuel + maintenance).toFixed(2)),
    };
  });
}

export function computeVehicleExpenses(
  vehicleId: string,
  fuelRecords: FuelRecord[],
  maintenanceRecords: MaintenanceRecord[]
): { fuelTotal: number; maintenanceTotal: number; combined: number; fuelLitres: number } {
  const vFuel = fuelRecords.filter((f) => f.vehicleId === vehicleId);
  const vMaint = maintenanceRecords.filter((m) => m.vehicleId === vehicleId);
  const fuelTotal = vFuel.reduce((sum, f) => sum + f.totalAmount, 0);
  const fuelLitres = vFuel.reduce((sum, f) => sum + f.quantity, 0);
  const maintenanceTotal = vMaint.reduce((sum, m) => sum + m.cost, 0);
  return {
    fuelTotal: Number(fuelTotal.toFixed(2)),
    maintenanceTotal: Number(maintenanceTotal.toFixed(2)),
    combined: Number((fuelTotal + maintenanceTotal).toFixed(2)),
    fuelLitres: Number(fuelLitres.toFixed(1)),
  };
}

export function computeDriverMetrics(driver: Driver, vehicles: Vehicle[]) {
  const vehicle = vehicles.find((v) => v.id === driver.assignedVehicleId) || null;
  const licenceStatus = getExpiryStatus(driver.licenceExpiryDate);
  const daysToExpiry = daysUntil(driver.licenceExpiryDate);
  return { vehicle, licenceStatus, daysToExpiry };
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

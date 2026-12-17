import {
  Activity,
  AlertCircle,
  CarFront,
  ChevronRight,
  FileText,
  Fuel,
  MapPin,
  Plus,
  Users,
  Wrench,
} from 'lucide-react';
import type {
  ActivityLog,
  Driver,
  FleetDocument,
  FuelRecord,
  MaintenanceRecord,
  UserRole,
  Vehicle,
} from '../types/svms';
import {
  aggregateMonthlyExpenses,
  computeVehicleHealth,
  formatCompactCurrency,
  formatCurrency,
  formatShortDate,
  getExpiryStatus,
  getSmartServiceReminders,
} from '../utils/fleetMetrics';
import { DonutBreakdownChart, InteractiveBarChart, InteractiveLineChart } from './Charts';
import { getHealthTone, getVehicleStatusTone, SemanticStatus } from './StatusText';

interface DashboardViewProps {
  role: UserRole;
  userName: string;
  vehicles: Vehicle[];
  drivers: Driver[];
  fuelRecords: FuelRecord[];
  maintenanceRecords: MaintenanceRecord[];
  documents: FleetDocument[];
  activities: ActivityLog[];
  onNavigate: (tab: string) => void;
  onQuickAction: (action: 'add-vehicle' | 'log-fuel' | 'schedule-service' | 'upload-doc') => void;
}

export function DashboardView({
  role,
  userName,
  vehicles,
  drivers,
  fuelRecords,
  maintenanceRecords,
  documents,
  activities,
  onNavigate,
  onQuickAction,
}: DashboardViewProps) {
  const activeCount = vehicles.filter((v) => v.status === 'Active').length;
  const maintenanceCount = vehicles.filter((v) => v.status === 'Maintenance').length;
  const idleCount = vehicles.filter((v) => v.status === 'Idle' || v.status === 'Retired').length;
  const readinessPct = vehicles.length > 0 ? Math.round((activeCount / vehicles.length) * 100) : 0;

  const reminders = getSmartServiceReminders(vehicles, maintenanceRecords);
  const monthlySeries = aggregateMonthlyExpenses(fuelRecords, maintenanceRecords);
  const currentMonthFuel = monthlySeries[monthlySeries.length - 1]?.fuel || 0;
  const totalFuelSpend = fuelRecords.reduce((sum, f) => sum + f.totalAmount, 0);
  const totalMaintSpend = maintenanceRecords.reduce((sum, m) => sum + m.cost, 0);

  const expiringDocs = documents.filter((d) => getExpiryStatus(d.expiryDate) !== 'Valid');
  const recentVehicles = [...vehicles]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 4);

  const statusSlices = [
    { label: 'Active', value: activeCount, color: '#10B981' },
    { label: 'In Maintenance', value: maintenanceCount, color: '#F59E0B' },
    { label: 'Idle / Retired', value: idleCount, color: '#64748B' },
  ];

  return (
    <div className="space-y-6">
      {/* Redesigned Command Hero Header */}
      <div className="rounded-2xl bg-[#0B162C] dark:bg-[#0D1A33] text-white p-6 lg:p-7 border border-slate-800 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-cyan-300">
              {role === 'driver' ? 'Driver Dispatch Workspace' : 'Mumbai – Navi Mumbai Fleet Hub'}
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {role === 'driver' ? `Welcome back, ${userName}` : 'Fleet Command Overview'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              {activeCount} of {vehicles.length} registered vehicles operational · {reminders.length} upcoming service alerts · {expiringDocs.length} compliance notices.
            </p>

            {/* Fleet Readiness Bar */}
            <div className="mt-5 max-w-md">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">Operational Readiness</span>
                <span className="font-mono font-bold text-cyan-300 tabular-nums">{readinessPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-cyan-400 transition-all duration-500"
                  style={{ width: `${readinessPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {role !== 'driver' && (
              <button
                type="button"
                onClick={() => onQuickAction('add-vehicle')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add Vehicle
              </button>
            )}
            <button
              type="button"
              onClick={() => onQuickAction('log-fuel')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Fuel className="h-3.5 w-3.5 text-cyan-300" />
              Log Refuel
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('schedule-service')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Wrench className="h-3.5 w-3.5 text-amber-300" />
              Schedule Service
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tracking')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <MapPin className="h-3.5 w-3.5 text-cyan-300" />
              Live Map
            </button>
          </div>
        </div>
      </div>

      {/* 6 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Registered Vehicles
            </span>
            <div className="h-8 w-8 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 flex items-center justify-center">
              <CarFront className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {vehicles.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('vehicles')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-0.5"
            >
              View Fleet <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {activeCount} Active · {idleCount} Idle/Retired
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active Vehicles
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center">
              <Activity className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {activeCount}
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {readinessPct}% Operational
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Cleared for Indian expressway &amp; metro dispatch
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Vehicles Under Maintenance
            </span>
            <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center">
              <Wrench className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {maintenanceCount}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-0.5"
            >
              Service Bays <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Maintenance YTD: {formatCompactCurrency(totalMaintSpend)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Drivers
            </span>
            <div className="h-8 w-8 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 flex items-center justify-center">
              <Users className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {drivers.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('drivers')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-0.5"
            >
              Directory <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {drivers.filter((d) => d.availabilityStatus === 'Available').length} Available ·{' '}
            {drivers.filter((d) => d.availabilityStatus === 'On Trip').length} On Trip
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Upcoming Service Reminders
            </span>
            <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center">
              <AlertCircle className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {reminders.length}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline tabular-nums"
            >
              {expiringDocs.length} Expiry Alerts
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {reminders.filter((r) => r.urgency === 'Overdue').length} Overdue ·{' '}
            {reminders.filter((r) => r.urgency !== 'Overdue').length} Due within 30 days
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Fuel Expenses (Dec / 6-Mo)
            </span>
            <div className="h-8 w-8 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 flex items-center justify-center">
              <Fuel className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(currentMonthFuel)}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('fuel')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline inline-flex items-center gap-0.5"
            >
              Ledger <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            6-month cumulative fuel: {formatCurrency(totalFuelSpend)}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Monthly Fuel &amp; Maintenance Expenses
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Six-month cost distribution across energy and workshop servicing
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-cyan-500" />
                Fuel
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-700 dark:bg-slate-400" />
                Maintenance
              </span>
            </div>
          </div>
          <InteractiveBarChart
            data={monthlySeries.map((m) => ({
              label: m.label,
              primary: m.fuel,
              secondary: m.maintenance,
            }))}
            primaryName="Fuel"
            secondaryName="Maintenance"
            secondaryColor="#475569"
          />
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Vehicle Status Distribution
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Live fleet readiness across registered vehicles
            </p>
            <DonutBreakdownChart
              slices={statusSlices}
              centerLabel="Total Fleet"
              centerValue={String(vehicles.length)}
            />
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
              Maintenance Cost Trend
            </h3>
            <InteractiveLineChart
              points={monthlySeries.map((m) => ({ label: m.label, value: m.maintenance }))}
              color="#06B6D4"
              height={130}
            />
          </div>
        </div>
      </div>

      {/* Bottom Grid: Recently Added Vehicles + Recent System Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recently Added Vehicles
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Includes VIN, RTO hub location, health rating, and assigned driver
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('vehicles')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline"
            >
              Manage All
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentVehicles.map((veh) => {
              const drv = drivers.find((d) => d.id === veh.assignedDriverId);
              const { health } = computeVehicleHealth(veh, maintenanceRecords, documents);
              return (
                <div
                  key={veh.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                        {veh.registrationNumber}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {veh.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {veh.brand} {veh.model} · {veh.fuelType} · Driver: {drv ? drv.name : 'Unassigned'}
                    </p>
                    {veh.currentLocation && (
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                        {veh.currentLocation}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <SemanticStatus label={veh.status} tone={getVehicleStatusTone(veh.status)} />
                    <SemanticStatus label={`Health: ${health}`} tone={getHealthTone(health)} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent System Activity
            </h2>
            <button
              type="button"
              onClick={() => onQuickAction('upload-doc')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline"
            >
              <FileText className="h-3.5 w-3.5" />
              Upload Doc
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activities.slice(0, 5).map((act) => (
              <div key={act.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                  {act.summary}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {act.actorName} · {act.entityType} · {formatShortDate(act.timestamp)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

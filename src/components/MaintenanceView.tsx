import React, { useMemo, useState } from 'react';
import { BellRing, Check, Plus, Trash2, Wrench, X } from 'lucide-react';
import type {
  MaintenanceRecord,
  MaintenanceStatus,
  UserRole,
  Vehicle,
} from '../types/svms';
import {
  aggregateMonthlyExpenses,
  formatCurrency,
  formatShortDate,
  getSmartServiceReminders,
} from '../utils/fleetMetrics';
import { InteractiveBarChart } from './Charts';
import { SemanticStatus } from './StatusText';

interface MaintenanceViewProps {
  role: UserRole;
  vehicles: Vehicle[];
  maintenanceRecords: MaintenanceRecord[];
  initialOpenCreate?: boolean;
  onConsumeQuickAction?: () => void;
  onCreateMaintenance: (payload: Partial<MaintenanceRecord>) => Promise<void>;
  onUpdateMaintenance: (id: string, payload: Partial<MaintenanceRecord>) => Promise<void>;
  onDeleteMaintenance: (id: string) => Promise<void>;
}

const STATUSES: MaintenanceStatus[] = ['Scheduled', 'In Progress', 'Completed'];

export function MaintenanceView({
  role,
  vehicles,
  maintenanceRecords,
  initialOpenCreate,
  onConsumeQuickAction,
  onCreateMaintenance,
  onUpdateMaintenance,
  onDeleteMaintenance,
}: MaintenanceViewProps) {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState<boolean>(Boolean(initialOpenCreate));
  const [submitting, setSubmitting] = useState(false);

  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id || '');
  const [serviceType, setServiceType] = useState('Periodic Preventive Service');
  const [serviceDate, setServiceDate] = useState('2026-12-20');
  const [nextServiceDate, setNextServiceDate] = useState('2027-06-20');
  const [serviceCentre, setServiceCentre] = useState('Tata Motors Commercial Pro-Care · Kalamboli, Navi Mumbai');
  const [cost, setCost] = useState<number>(8500);
  const [description, setDescription] = useState('Multi-point safety inspection, fluid top-up, and brake check.');
  const [status, setStatus] = useState<MaintenanceStatus>('Scheduled');

  const reminders = useMemo(
    () => getSmartServiceReminders(vehicles, maintenanceRecords),
    [vehicles, maintenanceRecords]
  );

  const filtered = useMemo(
    () =>
      statusFilter === 'All'
        ? maintenanceRecords
        : maintenanceRecords.filter((m) => m.status === statusFilter),
    [maintenanceRecords, statusFilter]
  );

  const monthlyMaint = aggregateMonthlyExpenses([], maintenanceRecords);
  const totalRepairCost = maintenanceRecords.reduce((s, r) => s + r.cost, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateMaintenance({
        vehicleId: vehicleId || vehicles[0]?.id,
        serviceType,
        serviceDate,
        nextServiceDate,
        serviceCentre,
        cost,
        description,
        status,
      });
      setFormOpen(false);
      onConsumeQuickAction?.();
    } finally {
      setSubmitting(false);
    }
  };

  const getMaintTone = (st: MaintenanceStatus) => {
    if (st === 'Completed') return 'good';
    if (st === 'In Progress') return 'warning';
    return 'info';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Maintenance &amp; Service Bays
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Schedule servicing, monitor workshop costs in ₹, and resolve upcoming maintenance reminders.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!vehicleId && vehicles[0]) setVehicleId(vehicles[0].id);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 text-cyan-400 dark:text-white" />
          Schedule Servicing
        </button>
      </div>

      {/* Upcoming Maintenance Reminders + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Smart Service Reminders
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {reminders.length} Due
            </span>
          </div>

          {reminders.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              All fleet vehicles are within nominal service intervals.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reminders.map((rem) => (
                <div key={rem.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {rem.vehicleNumber}
                    </span>
                    <SemanticStatus
                      label={
                        rem.daysRemaining < 0
                          ? `Overdue ${Math.abs(rem.daysRemaining)}d`
                          : rem.daysRemaining === 0
                            ? 'Due Today'
                            : `In ${rem.daysRemaining}d`
                      }
                      tone={rem.urgency === 'Overdue' ? 'critical' : 'warning'}
                    />
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200">
                    {rem.serviceType}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {rem.vehicleName} · Target: {formatShortDate(rem.dueDate)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Maintenance Cost History (₹)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total logged repairs &amp; scheduled servicing: {formatCurrency(totalRepairCost)}
              </p>
            </div>
          </div>
          <InteractiveBarChart
            data={monthlyMaint.map((m) => ({ label: m.label, primary: m.maintenance }))}
            primaryName="Maintenance Cost"
            primaryColor="#06B6D4"
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900">
          {['All', ...STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Showing {filtered.length} maintenance records
        </span>
      </div>

      {/* Service History Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Vehicle</th>
                <th className="py-3 px-4">Service Type &amp; Details</th>
                <th className="py-3 px-4">Service Date / Next</th>
                <th className="py-3 px-4">Service Centre</th>
                <th className="py-3 px-4 text-right">Cost</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    {rec.vehicleNumber}
                  </td>
                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="font-semibold text-slate-900 dark:text-white">{rec.serviceType}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {rec.description}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    <div>{formatShortDate(rec.serviceDate)}</div>
                    <div className="text-slate-400">Next: {formatShortDate(rec.nextServiceDate)}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300">{rec.serviceCentre}</td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(rec.cost)}
                  </td>
                  <td className="py-3.5 px-4">
                    <SemanticStatus label={rec.status} tone={getMaintTone(rec.status)} />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {rec.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateMaintenance(rec.id, {
                              status: rec.status === 'Scheduled' ? 'In Progress' : 'Completed',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500 hover:text-cyan-800 dark:hover:text-cyan-300 whitespace-nowrap"
                        >
                          {rec.status === 'Scheduled' ? (
                            <>
                              <Wrench className="h-3 w-3" /> Start
                            </>
                          ) : (
                            <>
                              <Check className="h-3 w-3" /> Complete
                            </>
                          )}
                        </button>
                      )}
                      {(role === 'admin' || role === 'owner') && (
                        <button
                          type="button"
                          onClick={() => onDeleteMaintenance(rec.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          aria-label="Delete maintenance record"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Maintenance Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Schedule / Log Maintenance
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  onConsumeQuickAction?.();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vehicle
                  </label>
                  <select
                    required
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} · {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service Type *
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service Date
                  </label>
                  <input
                    type="date"
                    required
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Next Service Date
                  </label>
                  <input
                    type="date"
                    required
                    value={nextServiceDate}
                    onChange={(e) => setNextServiceDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service Centre
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceCentre}
                    onChange={(e) => setServiceCentre(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Estimated / Actual Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={cost}
                    onChange={(e) => setCost(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    onConsumeQuickAction?.();
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Save Maintenance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

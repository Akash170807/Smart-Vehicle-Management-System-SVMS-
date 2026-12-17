import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit2,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Driver, DriverAvailability, UserRole, Vehicle } from '../types/svms';
import { computeDriverMetrics, formatShortDate } from '../utils/fleetMetrics';
import { getExpiryTone, SemanticStatus } from './StatusText';

interface DriversViewProps {
  role: UserRole;
  drivers: Driver[];
  vehicles: Vehicle[];
  onCreateDriver: (payload: Partial<Driver>) => Promise<void>;
  onUpdateDriver: (id: string, payload: Partial<Driver>) => Promise<void>;
  onDeleteDriver: (id: string) => Promise<void>;
}

const AVAILABILITY_STATES: DriverAvailability[] = [
  'Available',
  'On Trip',
  'Off Duty',
  'On Leave',
];

const EMPTY_DRIVER: Partial<Driver> = {
  driverCode: '',
  name: '',
  contactNumber: '',
  email: '',
  licenceNumber: '',
  licenceClass: 'LMV-TR Commercial',
  licenceExpiryDate: '2028-06-30',
  homeTerminal: 'BKC Logistics Hub, Mumbai',
  yearsExperience: 4,
  assignedVehicleId: null,
  availabilityStatus: 'Available',
};

export function DriversView({
  role,
  drivers,
  vehicles,
  onCreateDriver,
  onUpdateDriver,
  onDeleteDriver,
}: DriversViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Driver>>(EMPTY_DRIVER);
  const [inspectDriver, setInspectDriver] = useState<Driver | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canManage = role === 'admin' || role === 'owner';

  const licenceAlerts = useMemo(
    () =>
      drivers.filter((d) => {
        const { licenceStatus } = computeDriverMetrics(d, vehicles);
        return licenceStatus !== 'Valid';
      }),
    [drivers, vehicles]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter((d) => {
      const matchesQ =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.driverCode.toLowerCase().includes(q) ||
        d.licenceNumber.toLowerCase().includes(q) ||
        (d.homeTerminal || '').toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'All' || d.availabilityStatus === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [drivers, search, statusFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_DRIVER,
      driverCode: `DRV-${Math.floor(1100 + Math.random() * 8800)}`,
    });
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (d: Driver) => {
    setEditingId(d.id);
    setForm({ ...d });
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateDriver(editingId, form);
      } else {
        await onCreateDriver(form);
      }
      setFormOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save driver');
    } finally {
      setSubmitting(false);
    }
  };

  const getAvailabilityTone = (status: DriverAvailability) => {
    if (status === 'Available') return 'good';
    if (status === 'On Trip') return 'info';
    if (status === 'Off Duty') return 'neutral';
    return 'warning';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Driver Directory &amp; Dispatch
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage driver profiles, CDL classifications, vehicle assignments, and licence renewal reminders.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 text-cyan-400 dark:text-white" />
            Add Driver
          </button>
        )}
      </div>

      {/* Driving Licence Expiry Reminders */}
      {licenceAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Driving Licence Expiry Reminders ({licenceAlerts.length})
              </h2>
              <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-200">
                {licenceAlerts.map((d) => {
                  const { licenceStatus, daysToExpiry } = computeDriverMetrics(d, vehicles);
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-xl bg-white dark:bg-[#0D182D] px-3 py-2 border border-amber-200/80 dark:border-amber-900/60"
                    >
                      <span>
                        <strong className="text-slate-900 dark:text-white">{d.name}</strong> ({d.driverCode})
                      </span>
                      <span className="font-mono font-semibold text-amber-800 dark:text-amber-400 tabular-nums">
                        {licenceStatus} ({daysToExpiry < 0 ? `${Math.abs(daysToExpiry)}d overdue` : `${daysToExpiry}d left`})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Availability Filter */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search drivers by name, ID, terminal, email, or licence number..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
          {['All', ...AVAILABILITY_STATES].map((st) => (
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
      </div>

      {/* Drivers Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Driver &amp; Terminal</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Licence &amp; Expiry</th>
                <th className="py-3 px-4">Assigned Vehicle</th>
                <th className="py-3 px-4">Availability</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((d) => {
                const { vehicle, licenceStatus } = computeDriverMetrics(d, vehicles);
                return (
                  <tr key={d.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{d.name}</div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {d.driverCode} {d.yearsExperience ? `· ${d.yearsExperience} yrs exp` : ''}
                      </div>
                      {d.homeTerminal && (
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                          <span>{d.homeTerminal}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-mono">{d.contactNumber}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        <span>{d.email}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {d.licenceNumber}
                      </div>
                      {d.licenceClass && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {d.licenceClass}
                        </div>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          {formatShortDate(d.licenceExpiryDate)}
                        </span>
                        <SemanticStatus label={licenceStatus} tone={getExpiryTone(licenceStatus)} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {vehicle ? (
                        <div>
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                            {vehicle.registrationNumber}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{vehicle.name}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <SemanticStatus
                        label={d.availabilityStatus}
                        tone={getAvailabilityTone(d.availabilityStatus)}
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectDriver(d)}
                          className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/60"
                          aria-label={`View ${d.name}`}
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(d)}
                              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                              aria-label={`Edit ${d.name}`}
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDriver(d.id)}
                              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              aria-label={`Delete ${d.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Driver Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Driver Information' : 'Add Fleet Driver'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Driver Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Driver ID
                  </label>
                  <input
                    type="text"
                    required
                    value={form.driverCode || ''}
                    onChange={(e) => setForm({ ...form, driverCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.contactNumber || ''}
                    onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={form.email || ''}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Driving Licence Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.licenceNumber || ''}
                    onChange={(e) => setForm({ ...form, licenceNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Licence Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.licenceExpiryDate || ''}
                    onChange={(e) => setForm({ ...form, licenceExpiryDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Vehicle
                  </label>
                  <select
                    value={form.assignedVehicleId || ''}
                    onChange={(e) =>
                      setForm({ ...form, assignedVehicleId: e.target.value || null })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    <option value="">Unassigned</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} · {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Availability Status
                  </label>
                  <select
                    value={form.availabilityStatus || 'Available'}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        availabilityStatus: e.target.value as DriverAvailability,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {AVAILABILITY_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editingId ? 'Save Driver' : 'Add Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Driver Modal */}
      {inspectDriver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B162C] text-white">
              <div>
                <span className="font-mono text-xs text-cyan-300">{inspectDriver.driverCode}</span>
                <h2 className="font-display text-lg font-bold">{inspectDriver.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectDriver(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Contact Number</p>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {inspectDriver.contactNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
                  <p className="font-medium text-slate-900 dark:text-white mt-0.5">{inspectDriver.email}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Driving Licence</p>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {inspectDriver.licenceNumber}
                  </p>
                  {inspectDriver.licenceClass && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {inspectDriver.licenceClass}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Licence Expiry</p>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {formatShortDate(inspectDriver.licenceExpiryDate)}
                  </p>
                </div>
                {inspectDriver.homeTerminal && (
                  <div className="col-span-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Home Terminal</p>
                    <p className="font-medium text-slate-900 dark:text-white mt-0.5">
                      {inspectDriver.homeTerminal}
                    </p>
                  </div>
                )}
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
                  <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    {inspectDriver.safetyScore}%
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Safety Score</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
                  <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    {inspectDriver.totalTrips}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Completed Trips</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3">
                  <p className="font-mono text-lg font-bold text-cyan-800 dark:text-cyan-400 tabular-nums">
                    {inspectDriver.onTimeRate}%
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">On-Time Rate</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

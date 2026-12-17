import React, { useMemo, useState } from 'react';
import {
  Edit2,
  Eye,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Driver,
  FleetDocument,
  FuelRecord,
  FuelType,
  MaintenanceRecord,
  UserRole,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '../types/svms';
import {
  computeVehicleExpenses,
  computeVehicleHealth,
  formatCurrency,
  formatShortDate,
  getExpiryStatus,
} from '../utils/fleetMetrics';
import {
  getExpiryTone,
  getHealthTone,
  getVehicleStatusTone,
  SemanticStatus,
} from './StatusText';

interface VehiclesViewProps {
  role: UserRole;
  vehicles: Vehicle[];
  drivers: Driver[];
  fuelRecords: FuelRecord[];
  maintenanceRecords: MaintenanceRecord[];
  documents: FleetDocument[];
  initialOpenCreate?: boolean;
  onConsumeQuickAction?: () => void;
  onLocateVehicle?: (vehicleId: string) => void;
  onCreateVehicle: (payload: Partial<Vehicle>) => Promise<void>;
  onUpdateVehicle: (id: string, payload: Partial<Vehicle>) => Promise<void>;
  onDeleteVehicle: (id: string) => Promise<void>;
}

const VEHICLE_TYPES: VehicleType[] = ['Car', 'Bike', 'Bus', 'Truck', 'Van'];
const FUEL_TYPES: FuelType[] = ['Petrol', 'Diesel', 'Electric', 'Hybrid'];
const VEHICLE_STATUSES: VehicleStatus[] = ['Active', 'Maintenance', 'Idle', 'Retired'];

const EMPTY_FORM: Partial<Vehicle> = {
  registrationNumber: '',
  vin: '',
  name: '',
  brand: '',
  model: '',
  type: 'Car',
  manufacturingYear: 2025,
  fuelType: 'Petrol',
  engineSpec: '',
  insuranceProvider: 'ICICI Lombard Commercial Motor',
  policyNumber: '',
  insuranceExpiryDate: '2027-12-31',
  registrationExpiryDate: '2028-12-31',
  status: 'Active',
  assignedDriverId: null,
  odometer: 0,
  homeDepot: 'BKC Logistics Hub, Bandra Kurla Complex, Mumbai, MH',
  currentLocation: 'BKC Logistics Hub, Bandra Kurla Complex, Mumbai, MH',
  monthlyBudget: 35000,
};

export function VehiclesView({
  role,
  vehicles,
  drivers,
  fuelRecords,
  maintenanceRecords,
  documents,
  initialOpenCreate,
  onConsumeQuickAction,
  onLocateVehicle,
  onCreateVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
}: VehiclesViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const [formOpen, setFormOpen] = useState<boolean>(Boolean(initialOpenCreate));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Vehicle>>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [inspectVehicle, setInspectVehicle] = useState<Vehicle | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Vehicle | null>(null);

  const canManage = role === 'admin' || role === 'owner';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      const matchesQuery =
        !q ||
        v.registrationNumber.toLowerCase().includes(q) ||
        (v.vin || '').toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        (v.currentLocation || '').toLowerCase().includes(q);
      const matchesType = typeFilter === 'All' || v.type === typeFilter;
      const matchesStatus = statusFilter === 'All' || v.status === statusFilter;
      return matchesQuery && matchesType && matchesStatus;
    });
  }, [vehicles, search, typeFilter, statusFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
    onConsumeQuickAction?.();
  };

  const openEdit = (v: Vehicle) => {
    setEditingId(v.id);
    setForm({ ...v });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateVehicle(editingId, form);
      } else {
        await onCreateVehicle(form);
      }
      setFormOpen(false);
      onConsumeQuickAction?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save vehicle');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await onDeleteVehicle(confirmDelete.id);
      setConfirmDelete(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Vehicle Fleet Registry
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage VIN specifications, Google Maps locations, assigned drivers, health diagnostics, and insurance compliance.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 text-cyan-400 dark:text-white" />
            Add New Vehicle
          </button>
        )}
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Smart search by plate, VIN, brand, model, or location..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by vehicle type"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="All">All Types</option>
            {VEHICLE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            {['All', ...VEHICLE_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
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
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Registration, VIN &amp; Vehicle</th>
                <th className="py-3 px-4">Powertrain &amp; Location</th>
                <th className="py-3 px-4">Assigned Driver</th>
                <th className="py-3 px-4">Insurance / Reg</th>
                <th className="py-3 px-4">Status &amp; Health</th>
                <th className="py-3 px-4 text-right">Odometer</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      No matching vehicles found
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Adjust your search filters or register a new vehicle to populate the fleet list.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((veh) => {
                  const driver = drivers.find((d) => d.id === veh.assignedDriverId);
                  const { health } = computeVehicleHealth(veh, maintenanceRecords, documents);
                  const insStatus = getExpiryStatus(veh.insuranceExpiryDate);
                  return (
                    <tr key={veh.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-cyan-800 dark:text-cyan-300">
                            {veh.registrationNumber}
                          </span>
                          {veh.vin && (
                            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              VIN {veh.vin.slice(-6)}
                            </span>
                          )}
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          {veh.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {veh.brand} {veh.model} · {veh.manufacturingYear}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-[230px]">
                        <div className="text-slate-900 dark:text-slate-200 font-medium text-xs">
                          {veh.type} · {veh.fuelType}
                          {veh.avgEfficiency ? ` (${veh.avgEfficiency})` : ''}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                          <span className="truncate">{veh.currentLocation || veh.homeDepot}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {driver ? (
                          <div>
                            <div className="text-slate-900 dark:text-slate-100 font-medium text-xs">
                              {driver.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {driver.driverCode}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 dark:text-slate-400">Ins:</span>
                          <span className="font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatShortDate(veh.insuranceExpiryDate)}
                          </span>
                        </div>
                        <div className="mt-1">
                          <SemanticStatus label={`Ins ${insStatus}`} tone={getExpiryTone(insStatus)} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1">
                          <SemanticStatus label={veh.status} tone={getVehicleStatusTone(veh.status)} />
                          <SemanticStatus label={health} tone={getHealthTone(health)} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                        {veh.odometer.toLocaleString()} km
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {onLocateVehicle && (
                            <button
                              type="button"
                              onClick={() => onLocateVehicle(veh.id)}
                              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/60 transition-colors"
                              aria-label={`Locate ${veh.registrationNumber} on Google Maps`}
                              title="Locate on Google Maps"
                            >
                              <MapPin className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInspectVehicle(veh)}
                            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/60 transition-colors"
                            aria-label={`View ${veh.registrationNumber}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(veh)}
                                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                aria-label={`Edit ${veh.registrationNumber}`}
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(veh)}
                                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                aria-label={`Delete ${veh.registrationNumber}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Vehicle Details' : 'Register New Vehicle'}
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
              {formError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Registration Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.registrationNumber || ''}
                    onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                    placeholder="MH-02-EV-9021"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    17-Char VIN / Chassis No.
                  </label>
                  <input
                    type="text"
                    value={form.vin || ''}
                    onChange={(e) => setForm({ ...form, vin: e.target.value })}
                    placeholder="MA1TA2MK2P2A48201"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vehicle Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Tata Ace EV Cargo 07"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brand || ''}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="Tata Motors"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Model *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.model || ''}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    placeholder="Ace EV 1000"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Engine / Powertrain Spec
                  </label>
                  <input
                    type="text"
                    value={form.engineSpec || ''}
                    onChange={(e) => setForm({ ...form, engineSpec: e.target.value })}
                    placeholder="21.3 kWh LFP · 27 kW EVOGEN"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    value={form.type || 'Car'}
                    onChange={(e) => setForm({ ...form, type: e.target.value as VehicleType })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {VEHICLE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fuel Type
                  </label>
                  <select
                    value={form.fuelType || 'Petrol'}
                    onChange={(e) => setForm({ ...form, fuelType: e.target.value as FuelType })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {FUEL_TYPES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Manufacturing Year
                  </label>
                  <input
                    type="number"
                    min={1995}
                    max={2027}
                    value={form.manufacturingYear || 2025}
                    onChange={(e) => setForm({ ...form, manufacturingYear: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Odometer Reading (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.odometer ?? 0}
                    onChange={(e) => setForm({ ...form, odometer: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Insurance Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.insuranceExpiryDate || ''}
                    onChange={(e) => setForm({ ...form, insuranceExpiryDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Registration Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.registrationExpiryDate || ''}
                    onChange={(e) => setForm({ ...form, registrationExpiryDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Current Vehicle Status
                  </label>
                  <select
                    value={form.status || 'Active'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {VEHICLE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Driver
                  </label>
                  <select
                    value={form.assignedDriverId || ''}
                    onChange={(e) =>
                      setForm({ ...form, assignedDriverId: e.target.value || null })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    <option value="">Unassigned</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.driverCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Home Depot / Dispatch Location
                  </label>
                  <input
                    type="text"
                    value={form.homeDepot || ''}
                    onChange={(e) => setForm({ ...form, homeDepot: e.target.value })}
                    placeholder="BKC Logistics Hub, Bandra Kurla Complex, Mumbai, MH"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    onConsumeQuickAction?.();
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Register Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Vehicle Details Modal */}
      {inspectVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl max-h-[90vh] overflow-y-auto">
            {(() => {
              const drv = drivers.find((d) => d.id === inspectVehicle.assignedDriverId);
              const { health, reasons } = computeVehicleHealth(
                inspectVehicle,
                maintenanceRecords,
                documents
              );
              const expenses = computeVehicleExpenses(
                inspectVehicle.id,
                fuelRecords,
                maintenanceRecords
              );
              const vDocs = documents.filter(
                (d) => d.relatedType === 'vehicle' && d.relatedId === inspectVehicle.id
              );

              return (
                <>
                  <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-[#0B162C] text-white rounded-t-2xl">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-cyan-300">
                          {inspectVehicle.registrationNumber}
                        </span>
                        {inspectVehicle.vin && (
                          <span className="font-mono text-xs text-slate-400">
                            · VIN {inspectVehicle.vin}
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-lg font-bold">{inspectVehicle.name}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectVehicle(null)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-white"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="p-6 space-y-6">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Make &amp; Model</p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {inspectVehicle.brand} {inspectVehicle.model}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Powertrain</p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {inspectVehicle.type} · {inspectVehicle.fuelType}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Odometer</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                          {inspectVehicle.odometer.toLocaleString()} km
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Assigned Driver</p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {drv ? drv.name : 'Unassigned'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                        <p className="text-slate-500 dark:text-slate-400">Engine / Battery Spec</p>
                        <p className="font-semibold text-slate-900 dark:text-white mt-1">
                          {inspectVehicle.engineSpec || `${inspectVehicle.fuelType} Fleet Unit`}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                        <p className="text-slate-500 dark:text-slate-400">Current Map Location</p>
                        <p className="font-semibold text-slate-900 dark:text-white mt-1">
                          {inspectVehicle.currentLocation || inspectVehicle.homeDepot || 'BKC Mumbai Hub'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                          Vehicle Health Diagnostics
                        </h3>
                        <SemanticStatus label={`Health: ${health}`} tone={getHealthTone(health)} />
                        <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                          {reasons.map((r) => (
                            <li key={r}>· {r}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                          Recorded Operating Expenses
                        </h3>
                        <div className="space-y-1.5 text-sm">
                          <div className="flex justify-between">
                            <span className="text-slate-600 dark:text-slate-400">Fuel Total</span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                              {formatCurrency(expenses.fuelTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600 dark:text-slate-400">Maintenance Total</span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                              {formatCurrency(expenses.maintenanceTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800 font-semibold">
                            <span className="text-slate-900 dark:text-white">Combined TCO</span>
                            <span className="font-mono text-cyan-800 dark:text-cyan-400 tabular-nums">
                              {formatCurrency(expenses.combined)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <span>{inspectVehicle.insuranceProvider || 'Commercial Policy'}</span>
                        {inspectVehicle.policyNumber && (
                          <span className="font-mono ml-2 text-slate-800 dark:text-slate-200">
                            ({inspectVehicle.policyNumber})
                          </span>
                        )}
                        <span> · {vDocs.length} Linked Vault Docs</span>
                      </div>
                      {onLocateVehicle && (
                        <button
                          type="button"
                          onClick={() => {
                            const id = inspectVehicle.id;
                            setInspectVehicle(null);
                            onLocateVehicle(id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500"
                        >
                          <MapPin className="h-3.5 w-3.5 text-cyan-400 dark:text-white" />
                          Locate on Google Maps
                        </button>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6 shadow-xl">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Delete Vehicle {confirmDelete.registrationNumber}?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This removes {confirmDelete.name} from the active fleet registry and unassigns its linked driver.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
              >
                {submitting ? 'Deleting...' : 'Delete Vehicle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

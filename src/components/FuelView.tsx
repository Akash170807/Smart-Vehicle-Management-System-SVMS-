import React, { useMemo, useState } from 'react';
import { Fuel, Plus, Trash2, X } from 'lucide-react';
import type { FuelRecord, FuelType, UserRole, Vehicle } from '../types/svms';
import {
  aggregateMonthlyExpenses,
  formatCurrency,
  formatShortDate,
} from '../utils/fleetMetrics';
import { InteractiveBarChart } from './Charts';

interface FuelViewProps {
  role: UserRole;
  vehicles: Vehicle[];
  fuelRecords: FuelRecord[];
  initialOpenCreate?: boolean;
  onConsumeQuickAction?: () => void;
  onCreateFuelRecord: (payload: Partial<FuelRecord>) => Promise<void>;
  onDeleteFuelRecord: (id: string) => Promise<void>;
}

export function FuelView({
  role,
  vehicles,
  fuelRecords,
  initialOpenCreate,
  onConsumeQuickAction,
  onCreateFuelRecord,
  onDeleteFuelRecord,
}: FuelViewProps) {
  const [vehicleFilter, setVehicleFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState<boolean>(Boolean(initialOpenCreate));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defaultVeh = vehicles[0];
  const [vehicleId, setVehicleId] = useState(defaultVeh?.id || '');
  const [fuelType, setFuelType] = useState<FuelType>(defaultVeh?.fuelType || 'Diesel');
  const [quantity, setQuantity] = useState<number>(45);
  const [costPerLitre, setCostPerLitre] = useState<number>(94.0);
  const [date, setDate] = useState<string>('2026-12-17');
  const [odometerReading, setOdometerReading] = useState<number>(defaultVeh?.odometer || 0);
  const [station, setStation] = useState<string>('Tata Power EZ Charge Hub, BKC Mumbai');

  const autoTotal = useMemo(
    () => Number((Math.max(0, quantity) * Math.max(0, costPerLitre)).toFixed(2)),
    [quantity, costPerLitre]
  );

  const filtered = useMemo(
    () =>
      vehicleFilter === 'All'
        ? fuelRecords
        : fuelRecords.filter((f) => f.vehicleId === vehicleFilter),
    [fuelRecords, vehicleFilter]
  );

  const totalSpend = filtered.reduce((sum, f) => sum + f.totalAmount, 0);
  const totalQty = filtered.reduce((sum, f) => sum + f.quantity, 0);
  const avgRate = totalQty > 0 ? totalSpend / totalQty : 0;

  const monthlyFuel = aggregateMonthlyExpenses(filtered, []);

  const vehicleConsumption = useMemo(() => {
    return vehicles
      .map((v) => {
        const recs = fuelRecords.filter((f) => f.vehicleId === v.id);
        const spend = recs.reduce((s, r) => s + r.totalAmount, 0);
        const qty = recs.reduce((s, r) => s + r.quantity, 0);
        return {
          vehicle: v,
          refuels: recs.length,
          qty: Number(qty.toFixed(1)),
          spend: Number(spend.toFixed(2)),
        };
      })
      .sort((a, b) => b.spend - a.spend);
  }, [vehicles, fuelRecords]);

  const handleVehicleSelect = (id: string) => {
    setVehicleId(id);
    const v = vehicles.find((item) => item.id === id);
    if (v) {
      setFuelType(v.fuelType);
      setCostPerLitre(v.fuelType === 'Electric' ? 18.0 : v.fuelType === 'Diesel' ? 93.5 : 103.2);
      setOdometerReading(v.odometer + 250);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onCreateFuelRecord({
        vehicleId: vehicleId || vehicles[0]?.id,
        fuelType,
        quantity,
        costPerLitre,
        totalAmount: autoTotal,
        date,
        odometerReading,
        station,
      });
      setFormOpen(false);
      onConsumeQuickAction?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save fuel record');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Fuel &amp; Energy Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Log refuelling and EV charging sessions in ₹ with automatic cost calculation and consumption reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (vehicles[0] && !vehicleId) handleVehicleSelect(vehicles[0].id);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 text-cyan-400 dark:text-white" />
          Add Fuel Record
        </button>
      </div>

      {/* KPI Strip + Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Filtered Fuel Spend</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totalSpend)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {filtered.length} recorded transactions
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Volume / Energy</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totalQty.toFixed(1)} L / kWh
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Combined fuel &amp; EV energy</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Weighted Average Rate</p>
          <p className="mt-2 font-mono text-2xl font-bold text-cyan-800 dark:text-cyan-400 tabular-nums">
            {formatCurrency(avgRate)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Per litre / kWh</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-5">
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Vehicle History Filter
          </label>
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="All">All Fleet Vehicles</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registrationNumber} · {v.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Charts + Vehicle-Wise Consumption */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
            Monthly Fuel Expense Graph (₹)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Monthly refuelling and charging expenditure
          </p>
          <InteractiveBarChart
            data={monthlyFuel.map((m) => ({ label: m.label, primary: m.fuel }))}
            primaryName="Fuel Expense"
            primaryColor="#06B6D4"
          />
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
            Vehicle-Wise Consumption Report
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Cumulative quantity and spend per vehicle
          </p>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {vehicleConsumption.map((row) => (
              <div key={row.vehicle.id} className="py-3 flex items-center justify-between text-xs">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-slate-900 dark:text-white">
                    {row.vehicle.registrationNumber}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 truncate">
                    {row.vehicle.name} · {row.refuels} logs
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(row.spend)}</p>
                  <p className="text-slate-500 dark:text-slate-400">{row.qty} L/kWh</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Fuel Ledger Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Fuel className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Refuelling &amp; Charging Ledger
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Vehicle Number</th>
                <th className="py-3 px-4">Fuel Type</th>
                <th className="py-3 px-4 text-right">Quantity</th>
                <th className="py-3 px-4 text-right">Cost / Unit</th>
                <th className="py-3 px-4 text-right">Total Amount</th>
                <th className="py-3 px-4 text-right">Odometer</th>
                <th className="py-3 px-4">Station</th>
                {(role === 'admin' || role === 'owner') && (
                  <th className="py-3 px-4 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatShortDate(rec.date)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    {rec.vehicleNumber}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">{rec.fuelType}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-800 dark:text-slate-200 tabular-nums">
                    {rec.quantity} {rec.fuelType === 'Electric' ? 'kWh' : 'L'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    {formatCurrency(rec.costPerLitre)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(rec.totalAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {rec.odometerReading.toLocaleString()} km
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">{rec.station}</td>
                  {(role === 'admin' || role === 'owner') && (
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteFuelRecord(rec.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        aria-label="Delete fuel record"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Fuel Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Log Refuelling Record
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
              {error && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vehicle
                  </label>
                  <select
                    required
                    value={vehicleId}
                    onChange={(e) => handleVehicleSelect(e.target.value)}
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
                    Fuel Type
                  </label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value as FuelType)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {(['Petrol', 'Diesel', 'Electric', 'Hybrid'] as const).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Quantity ({fuelType === 'Electric' ? 'kWh' : 'Litres'})
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cost per {fuelType === 'Electric' ? 'kWh' : 'Litre'} (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={costPerLitre}
                    onChange={(e) => setCostPerLitre(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date of Refuelling
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Odometer Reading (km)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={odometerReading}
                    onChange={(e) => setOdometerReading(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fuel Station / Charging Hub
                </label>
                <input
                  type="text"
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="rounded-xl border border-cyan-200 dark:border-cyan-900/60 bg-cyan-50/60 dark:bg-cyan-950/40 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-cyan-950 dark:text-cyan-100">
                  Calculated Total Fuel Cost
                </span>
                <span className="font-mono text-lg font-bold text-cyan-900 dark:text-cyan-300 tabular-nums">
                  {formatCurrency(autoTotal)}
                </span>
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
                  {submitting ? 'Saving...' : 'Save Fuel Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

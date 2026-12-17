import { useMemo, useState } from 'react';
import { Calculator, Download, GitCompare, Printer } from 'lucide-react';
import type {
  Driver,
  FleetDocument,
  FuelRecord,
  MaintenanceRecord,
  TripHistoryEntry,
  Vehicle,
} from '../types/svms';
import {
  aggregateMonthlyExpenses,
  computeVehicleExpenses,
  computeVehicleHealth,
  downloadCsv,
  formatCurrency,
} from '../utils/fleetMetrics';
import { DonutBreakdownChart, InteractiveBarChart, InteractiveLineChart } from './Charts';
import { getHealthTone, SemanticStatus } from './StatusText';

interface AnalyticsViewProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  fuelRecords: FuelRecord[];
  maintenanceRecords: MaintenanceRecord[];
  documents: FleetDocument[];
  trips: TripHistoryEntry[];
}

export function AnalyticsView({
  vehicles,
  drivers,
  fuelRecords,
  maintenanceRecords,
  documents,
  trips,
}: AnalyticsViewProps) {
  const [startDate, setStartDate] = useState('2026-07-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  // Vehicle Comparison state
  const [compareA, setCompareA] = useState(vehicles[0]?.id || '');
  const [compareB, setCompareB] = useState(vehicles[1]?.id || vehicles[0]?.id || '');

  // Expense Calculator state
  const [calcVehicleId, setCalcVehicleId] = useState(vehicles[0]?.id || '');
  const [projectedMonths, setProjectedMonths] = useState(12);

  const filteredFuel = useMemo(
    () => fuelRecords.filter((f) => f.date >= startDate && f.date <= endDate),
    [fuelRecords, startDate, endDate]
  );

  const filteredMaint = useMemo(
    () => maintenanceRecords.filter((m) => m.serviceDate >= startDate && m.serviceDate <= endDate),
    [maintenanceRecords, startDate, endDate]
  );

  const monthlySeries = aggregateMonthlyExpenses(filteredFuel, filteredMaint);

  const vehicleExpenses = useMemo(
    () =>
      vehicles.map((v) => {
        const exp = computeVehicleExpenses(v.id, filteredFuel, filteredMaint);
        const { health } = computeVehicleHealth(v, maintenanceRecords, documents);
        const tripDist = trips
          .filter((t) => t.vehicleId === v.id)
          .reduce((s, t) => s + t.distanceKm, 0);
        return {
          vehicle: v,
          ...exp,
          health,
          tripDist: Number(tripDist.toFixed(1)),
        };
      }),
    [vehicles, filteredFuel, filteredMaint, maintenanceRecords, documents, trips]
  );

  const fuelTotal = filteredFuel.reduce((s, f) => s + f.totalAmount, 0);
  const maintTotal = filteredMaint.reduce((s, m) => s + m.cost, 0);

  const fuelMixSlices = useMemo(() => {
    const counts: Record<string, number> = {
      Electric: 0,
      Hybrid: 0,
      Diesel: 0,
      Petrol: 0,
    };
    vehicles.forEach((v) => {
      counts[v.fuelType] = (counts[v.fuelType] || 0) + 1;
    });
    return [
      { label: 'Electric', value: counts.Electric, color: '#06B6D4' },
      { label: 'Hybrid', value: counts.Hybrid, color: '#10B981' },
      { label: 'Diesel', value: counts.Diesel, color: '#475569' },
      { label: 'Petrol', value: counts.Petrol, color: '#F59E0B' },
    ];
  }, [vehicles]);

  const handleExportCsv = () => {
    const headers = [
      'Registration Number',
      'Vehicle Name',
      'Type',
      'Fuel Type',
      'Status',
      'Health',
      'Odometer (km)',
      'Fuel Spend (INR)',
      'Maintenance Spend (INR)',
      'Combined Expense (INR)',
    ];
    const rows = vehicleExpenses.map((row) => [
      row.vehicle.registrationNumber,
      row.vehicle.name,
      row.vehicle.type,
      row.vehicle.fuelType,
      row.vehicle.status,
      row.health,
      row.vehicle.odometer,
      row.fuelTotal.toFixed(2),
      row.maintenanceTotal.toFixed(2),
      row.combined.toFixed(2),
    ]);
    downloadCsv(`svms-fleet-analytics-${startDate}-to-${endDate}.csv`, headers, rows);
  };

  const handleExportPdf = () => {
    window.print();
  };

  const compA = vehicleExpenses.find((r) => r.vehicle.id === compareA) || vehicleExpenses[0];
  const compB = vehicleExpenses.find((r) => r.vehicle.id === compareB) || vehicleExpenses[1] || vehicleExpenses[0];

  const calcRow = vehicleExpenses.find((r) => r.vehicle.id === calcVehicleId) || vehicleExpenses[0];
  const monthlyAvgCalc = calcRow ? calcRow.combined / 6 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Reports, Analytics &amp; Cost Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Analyze fleet expenditure in Indian Rupees (₹), compare vehicles side-by-side, and export CSV or PDF reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D182D] text-slate-800 dark:text-slate-200 text-xs font-semibold hover:border-cyan-500 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5 text-cyan-400 dark:text-white" />
            Download PDF Report
          </button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Reporting Window:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-slate-800 dark:text-white"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-slate-800 dark:text-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums">
          <span className="text-slate-600 dark:text-slate-400">
            Fuel: <strong className="text-slate-900 dark:text-white">{formatCurrency(fuelTotal)}</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Maintenance: <strong className="text-slate-900 dark:text-white">{formatCurrency(maintTotal)}</strong>
          </span>
          <span className="text-cyan-800 dark:text-cyan-400 font-bold">
            Total: {formatCurrency(fuelTotal + maintTotal)}
          </span>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
            Vehicle-Wise Fuel vs Maintenance Expenses (₹)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Cost comparison per registered plate in the selected period
          </p>
          <InteractiveBarChart
            data={vehicleExpenses.map((r) => ({
              label: r.vehicle.registrationNumber.slice(-7),
              primary: r.fuelTotal,
              secondary: r.maintenanceTotal,
            }))}
            primaryName="Fuel"
            secondaryName="Maintenance"
            secondaryColor="#475569"
          />
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
            Fleet Powertrain Composition
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Distribution by energy source across {vehicles.length} vehicles
          </p>
          <DonutBreakdownChart
            slices={fuelMixSlices}
            centerLabel="Vehicles"
            centerValue={String(vehicles.length)}
          />
        </div>
      </div>

      {/* Line Chart + Expense Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
            Combined Monthly Operating Trend (₹)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Total monthly fleet spend (Fuel + Servicing)
          </p>
          <InteractiveLineChart
            points={monthlySeries.map((m) => ({ label: m.label, value: m.total }))}
            color="#06B6D4"
          />
        </div>

        {/* Smart Expense Calculator */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Calculator className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Smart Expense Calculator
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Calculate vehicle-wise expenses and project operating budget in ₹
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Vehicle
                </label>
                <select
                  value={calcVehicleId}
                  onChange={(e) => setCalcVehicleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white"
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
                  Projection Horizon: {projectedMonths} Months
                </label>
                <input
                  type="range"
                  min={1}
                  max={24}
                  value={projectedMonths}
                  onChange={(e) => setProjectedMonths(Number(e.target.value))}
                  className="w-full accent-cyan-600"
                />
              </div>
            </div>
          </div>

          {calcRow && (
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Recorded Fuel Cost</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(calcRow.fuelTotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Recorded Maintenance</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(calcRow.maintenanceTotal)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-sm font-bold">
                <span className="text-slate-900 dark:text-white">Projected {projectedMonths}-Mo Spend</span>
                <span className="font-mono text-cyan-800 dark:text-cyan-400 tabular-nums">
                  {formatCurrency(monthlyAvgCalc * projectedMonths)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Smart Feature: Vehicle Comparison */}
      {compA && compB && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Side-by-Side Vehicle Comparison
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Compare fuel consumption, maintenance expenditure, and health scores
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} · {v.name}
                  </option>
                ))}
              </select>
              <span className="text-xs font-semibold text-slate-400">vs</span>
              <select
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} · {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[compA, compB].map((item, idx) => (
              <div
                key={`${item.vehicle.id}-${idx}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-semibold text-cyan-800 dark:text-cyan-400">
                      {item.vehicle.registrationNumber}
                    </span>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {item.vehicle.name} ({item.vehicle.brand} {item.vehicle.model})
                    </h3>
                  </div>
                  <SemanticStatus label={item.health} tone={getHealthTone(item.health)} />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Fuel Cost</span>
                    <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {formatCurrency(item.fuelTotal)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Maintenance</span>
                    <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {formatCurrency(item.maintenanceTotal)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Combined TCO</span>
                    <p className="font-mono font-bold text-cyan-800 dark:text-cyan-400 mt-0.5 tabular-nums">
                      {formatCurrency(item.combined)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Driver Performance & Vehicle Usage Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Driver Performance Summary
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">Driver</th>
                  <th className="py-2.5 px-4 text-right">Trips</th>
                  <th className="py-2.5 px-4 text-right">Safety</th>
                  <th className="py-2.5 px-4 text-right">On-Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{d.name}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">{d.totalTrips}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">{d.safetyScore}%</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {d.onTimeRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Vehicle Usage &amp; Expense Ledger
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">Vehicle</th>
                  <th className="py-2.5 px-4 text-right">Odometer</th>
                  <th className="py-2.5 px-4 text-right">Fuel Volume</th>
                  <th className="py-2.5 px-4 text-right">Combined Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {vehicleExpenses.map((row) => (
                  <tr key={row.vehicle.id}>
                    <td className="py-3 px-4">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {row.vehicle.registrationNumber}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {row.vehicle.odometer.toLocaleString()} km
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {row.fuelLitres}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(row.combined)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

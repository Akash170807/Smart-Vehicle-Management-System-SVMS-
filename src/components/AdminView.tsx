import React, { useState } from 'react';
import {
  Activity,
  CarFront,
  Database,
  Edit2,
  FileText,
  Fuel,
  Shield,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  Driver,
  FleetDocument,
  FuelRecord,
  MaintenanceRecord,
  UserAccount,
  UserRole,
  Vehicle,
} from '../types/svms';
import { formatCompactCurrency, formatShortDate } from '../utils/fleetMetrics';
import { SemanticStatus } from './StatusText';

interface AdminViewProps {
  currentUser: UserAccount;
  users: UserAccount[];
  vehicles: Vehicle[];
  drivers: Driver[];
  fuelRecords: FuelRecord[];
  maintenanceRecords: MaintenanceRecord[];
  documents: FleetDocument[];
  activities: ActivityLog[];
  onUpdateUser: (
    id: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      status?: UserAccount['status'];
      role?: UserRole;
    }
  ) => Promise<void>;
  onOpenEditMyProfile: () => void;
  onNavigate: (tab: string) => void;
}

export function AdminView({
  currentUser,
  users,
  vehicles,
  drivers,
  fuelRecords,
  maintenanceRecords,
  documents,
  activities,
  onUpdateUser,
  onOpenEditMyProfile,
  onNavigate,
}: AdminViewProps) {
  const [subTab, setSubTab] = useState<'users' | 'audit' | 'architecture'>('users');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('owner');
  const [editStatus, setEditStatus] = useState<UserAccount['status']>('Active');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const totalSpend =
    fuelRecords.reduce((s, f) => s + f.totalAmount, 0) +
    maintenanceRecords.reduce((s, m) => s + m.cost, 0);

  const handleToggleStatus = async (u: UserAccount) => {
    setBusyId(u.id);
    try {
      await onUpdateUser(u.id, {
        status: u.status === 'Active' ? 'Suspended' : 'Active',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (u: UserAccount, role: UserRole) => {
    setBusyId(u.id);
    try {
      await onUpdateUser(u.id, { role });
    } finally {
      setBusyId(null);
    }
  };

  const openEditUserModal = (u: UserAccount) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditPhone(u.phone);
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditError(null);
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      await onUpdateUser(editingUser.id, {
        name: editName,
        email: editEmail,
        phone: editPhone,
        role: editingUser.id === currentUser.id ? undefined : editRole,
        status: editingUser.id === currentUser.id ? undefined : editStatus,
      });
      setEditingUser(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update user profile');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            System Administration Console
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Edit admin &amp; user profiles, monitor cross-fleet operations, inspect audit trails, and review backend architecture.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenEditMyProfile}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D182D] text-slate-800 dark:text-slate-200 text-xs font-semibold hover:border-cyan-500 transition-colors whitespace-nowrap"
          >
            <UserCog className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
            Edit Admin Profile
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 whitespace-nowrap"
          >
            Generate Executive Report
          </button>
        </div>
      </div>

      {/* Admin Quick Module Oversight */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Users', count: users.length, icon: Users, tab: 'admin' },
          { label: 'Vehicles', count: vehicles.length, icon: CarFront, tab: 'vehicles' },
          { label: 'Drivers', count: drivers.length, icon: Shield, tab: 'drivers' },
          { label: 'Service Logs', count: maintenanceRecords.length, icon: Wrench, tab: 'maintenance' },
          { label: 'Fuel Logs', count: fuelRecords.length, icon: Fuel, tab: 'fuel' },
          { label: 'Documents', count: documents.length, icon: FileText, tab: 'documents' },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.label}
              type="button"
              onClick={() => onNavigate(tile.tab)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-4 text-left hover:border-cyan-500 transition-colors"
            >
              <Icon className="h-4 w-4 text-cyan-700 dark:text-cyan-400" />
              <p className="mt-2 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {tile.count}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tile.label}</p>
            </button>
          );
        })}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'users'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Registered Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'audit'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            System Activity ({activities.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('architecture')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'architecture'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Java 21 + Spring Boot Blueprint
          </button>
        </div>

        <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          Total Tracked Fleet Spend:{' '}
          <strong className="text-slate-900 dark:text-white">{formatCompactCurrency(totalSpend)}</strong>
        </span>
      </div>

      {subTab === 'users' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Profile &amp; Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">{u.name}</span>
                          {isSelf && (
                            <span className="font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-400">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">{u.phone}</td>
                      <td className="py-3.5 px-4">
                        <select
                          disabled={isSelf || busyId === u.id}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 disabled:opacity-60"
                        >
                          <option value="owner">Owner</option>
                          <option value="driver">Driver</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <SemanticStatus
                          label={u.status}
                          tone={u.status === 'Active' ? 'good' : 'critical'}
                        />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {formatShortDate(u.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === u.id}
                              onClick={() => handleToggleStatus(u)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                u.status === 'Active'
                                  ? 'border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                                  : 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                              }`}
                            >
                              {u.status === 'Active' ? 'Suspend' : 'Activate'}
                            </button>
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
      )}

      {subTab === 'audit' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] divide-y divide-slate-100 dark:divide-slate-800">
          {activities.map((act) => (
            <div key={act.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <Activity className="h-4 w-4 text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{act.summary}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {act.actorName} ({act.actorRole}) · {act.action}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 shrink-0">
                {formatShortDate(act.timestamp)}
              </span>
            </div>
          ))}
        </div>
      )}

      {subTab === 'architecture' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <Database className="h-5 w-5 text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Backend Integration Structure (Express Runtime &amp; Spring Boot 3 / MySQL Target)
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                This workspace runs against a live Node.js/Express REST API with persistent server storage and scrypt authentication. The frontend client (<code className="font-mono text-slate-900 dark:text-white">src/services/apiClient.ts</code>) maps 1:1 to a Java 21 + Spring Boot 3 + MySQL controller contract:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-white">Spring Boot 3 REST Endpoints</p>
              <ul className="space-y-1 font-mono text-slate-700 dark:text-slate-300">
                <li>POST /api/auth/login · /api/auth/register</li>
                <li>PATCH /api/auth/profile</li>
                <li>GET/POST/PUT/DELETE /api/vehicles</li>
                <li>GET/POST/PUT/DELETE /api/drivers</li>
                <li>GET/POST/DELETE /api/fuel</li>
                <li>GET/POST/PUT/DELETE /api/maintenance</li>
                <li>GET/POST/DELETE /api/documents</li>
                <li>PATCH /api/admin/users/{'{id}'}</li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-2">
              <p className="font-semibold text-slate-900 dark:text-white">MySQL 8 Relational Tables</p>
              <ul className="space-y-1 font-mono text-slate-700 dark:text-slate-300">
                <li>svms_users (id, name, email, phone, password_hash, role, status)</li>
                <li>svms_vehicles (id, reg_number, vin, type, fuel_type, driver_id)</li>
                <li>svms_drivers (id, driver_code, licence_no, expiry_date)</li>
                <li>svms_fuel_logs (id, vehicle_id, qty, rate, total_inr, odometer)</li>
                <li>svms_maintenance (id, vehicle_id, service_date, next_date, cost_inr)</li>
                <li>svms_documents (id, doc_type, related_id, expiry_date)</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Edit Any User / Admin Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B162C] text-white">
              <div>
                <span className="font-mono text-xs text-cyan-300 uppercase">
                  {editingUser.role} Account
                </span>
                <h2 className="font-display text-base font-bold">Edit Profile · {editingUser.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUserEdit} className="p-6 space-y-4">
              {editError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Number *
                </label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              {editingUser.id !== currentUser.id && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Role
                    </label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="owner">Owner</option>
                      <option value="driver">Driver</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as UserAccount['status'])}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="Active">Active</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-lg bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

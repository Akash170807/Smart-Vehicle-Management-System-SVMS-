import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CarFront,
  ChevronDown,
  FileText,
  Fuel,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { DocumentsView } from './components/DocumentsView';
import { DriversView } from './components/DriversView';
import { FuelView } from './components/FuelView';
import { MaintenanceView } from './components/MaintenanceView';
import { NotificationsPanel } from './components/NotificationsPanel';
import { SvmsLogo } from './components/SvmsLogo';
import { TrackingView } from './components/TrackingView';
import { VehiclesView } from './components/VehiclesView';
import { apiClient } from './services/apiClient';
import type {
  AuthSession,
  Driver,
  FleetDocument,
  FleetStatePayload,
  FuelRecord,
  MaintenanceRecord,
  NotificationItem,
  UserAccount,
  UserRole,
  Vehicle,
} from './types/svms';

type TabId =
  | 'dashboard'
  | 'vehicles'
  | 'drivers'
  | 'tracking'
  | 'fuel'
  | 'maintenance'
  | 'documents'
  | 'analytics'
  | 'admin';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [fleet, setFleet] = useState<FleetStatePayload | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [trackedVehicleId, setTrackedVehicleId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [quickModal, setQuickModal] = useState<
    'add-vehicle' | 'log-fuel' | 'schedule-service' | 'upload-doc' | null
  >(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [loadingFleet, setLoadingFleet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Dark Mode persisted in localStorage
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('svms-theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Self Profile Edit Form State
  const [profileName, setProfileName] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profilePassword, setProfilePassword] = useState('');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('svms-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileMenuOpen]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshFleet = useCallback(async () => {
    setLoadingFleet(true);
    try {
      const data = await apiClient.fetchFleetState();
      setFleet(data);
    } finally {
      setLoadingFleet(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      refreshFleet().catch(() => {});
    }
  }, [session, refreshFleet]);

  const handleAuthenticated = (authSession: AuthSession) => {
    apiClient.setToken(authSession.token);
    setSession(authSession);
    if (authSession.user.role === 'admin') {
      setActiveTab('admin');
    } else {
      setActiveTab('dashboard');
    }
  };

  const handleLogout = () => {
    apiClient.setToken(null);
    setSession(null);
    setFleet(null);
    setProfileMenuOpen(false);
    setEditProfileOpen(false);
    setActiveTab('dashboard');
  };

  const openMyProfileModal = () => {
    if (!session) return;
    setProfileName(session.user.name);
    setProfileEmail(session.user.email);
    setProfilePhone(session.user.phone);
    setProfilePassword('');
    setProfileError(null);
    setProfileMenuOpen(false);
    setEditProfileOpen(true);
  };

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      const res = await apiClient.updateMyProfile({
        name: profileName,
        email: profileEmail,
        phone: profilePhone,
        newPassword: profilePassword.trim() ? profilePassword : undefined,
      });
      setSession((prev) => (prev ? { ...prev, user: res.user } : prev));
      await refreshFleet();
      setEditProfileOpen(false);
      showToast('Profile details updated.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const navItems = useMemo(() => {
    const role = session?.user.role || 'owner';
    const items: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'vehicles', label: 'Vehicles', icon: CarFront },
      { id: 'drivers', label: 'Drivers', icon: Users },
      { id: 'tracking', label: 'Google Maps Tracking', icon: MapPin },
      { id: 'fuel', label: 'Fuel Management', icon: Fuel },
      { id: 'maintenance', label: 'Maintenance', icon: Wrench },
      { id: 'documents', label: 'Documents', icon: FileText },
      { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
    ];
    if (role === 'admin') {
      items.push({ id: 'admin', label: 'Admin Panel', icon: ShieldCheck });
    }
    return items;
  }, [session?.user.role]);

  const unreadCount = useMemo(
    () => (fleet?.notifications || []).filter((n) => !n.read).length,
    [fleet?.notifications]
  );

  // Global Smart Search dropdown results
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q || !fleet) return [];
    const matchedVehicles = fleet.vehicles
      .filter(
        (v) =>
          v.registrationNumber.toLowerCase().includes(q) ||
          (v.vin || '').toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          v.brand.toLowerCase().includes(q) ||
          v.model.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((v) => ({
        id: v.id,
        label: `${v.registrationNumber} · ${v.name}`,
        sub: `${v.brand} ${v.model} (${v.status})`,
        tab: 'vehicles' as TabId,
      }));
    const matchedDrivers = fleet.drivers
      .filter(
        (d) =>
          d.name.toLowerCase().includes(q) || d.driverCode.toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((d) => ({
        id: d.id,
        label: `${d.name} · ${d.driverCode}`,
        sub: `Driver (${d.availabilityStatus})`,
        tab: 'drivers' as TabId,
      }));
    return [...matchedVehicles, ...matchedDrivers];
  }, [globalSearch, fleet]);

  if (!session) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  const currentTabTitle =
    navItems.find((n) => n.id === activeTab)?.label || 'Dashboard';

  const handleQuickAction = (
    action: 'add-vehicle' | 'log-fuel' | 'schedule-service' | 'upload-doc'
  ) => {
    setQuickModal(action);
    if (action === 'add-vehicle') setActiveTab('vehicles');
    else if (action === 'log-fuel') setActiveTab('fuel');
    else if (action === 'schedule-service') setActiveTab('maintenance');
    else if (action === 'upload-doc') setActiveTab('documents');
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] dark:bg-[#060D1A] text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* Google Maps Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="sticky top-0 z-50 bg-amber-50 dark:bg-amber-950 border-b border-amber-300 dark:border-amber-800 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold"
              >
                Google Maps Platform documentation
              </a>{' '}
              to switch to a project API key.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMapsQuotaExceeded(false)}
            className="p-1 rounded hover:bg-amber-200/50 dark:hover:bg-amber-900"
            aria-label="Dismiss banner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        {/* Mobile Sidebar Backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Deep Navy Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B162C] dark:bg-[#091224] text-white flex flex-col border-r border-white/10 transition-transform duration-200 lg:static lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
            <SvmsLogo />
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-2.5 shrink-0">
            <div className="px-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{session.user.name}</p>
                <p className="text-[11px] text-cyan-300 capitalize">
                  {session.user.role === 'owner'
                    ? 'Vehicle Owner'
                    : session.user.role === 'admin'
                      ? 'Fleet Administrator'
                      : 'Fleet Driver'}
                </p>
              </div>
              <button
                type="button"
                onClick={openMyProfileModal}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-300 transition-colors shrink-0"
                title="Edit Profile"
                aria-label="Edit my profile"
              >
                <UserCog className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
              >
                {darkMode ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                    Light
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-cyan-300" />
                    Dark
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <header className="h-16 bg-white/85 dark:bg-[#0B1426]/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-6 sticky top-0 z-30 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 text-sm truncate">
                <span className="text-slate-400 hidden sm:inline">SVMS</span>
                <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">/</span>
                <span className="font-display font-semibold text-slate-900 dark:text-white truncate">
                  {currentTabTitle}
                </span>
              </div>
            </div>

            {/* Smart Search */}
            <div className="relative flex-1 max-w-md hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Smart search plate, VIN, brand, or driver..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D182D] shadow-lg overflow-hidden z-40">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(res.tab);
                        setGlobalSearch('');
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">{res.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{res.sub}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-cyan-500 hover:text-cyan-800 dark:hover:text-cyan-300 transition-colors"
                aria-label="Open notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-cyan-600 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Profile Menu Dropdown (with Dark Mode + Edit Profile + Sign Out) */}
              <div className="relative pl-2 border-l border-slate-200 dark:border-slate-800" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  className="flex items-center gap-2.5 py-1 px-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                  aria-expanded={profileMenuOpen}
                  aria-label="Open profile menu"
                >
                  <div className="h-8 w-8 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-cyan-300 dark:text-white font-display text-xs font-bold flex items-center justify-center">
                    {session.user.name
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')}
                  </div>
                  <div className="hidden sm:block text-left">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap leading-tight">
                      {session.user.name}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 capitalize">
                      {session.user.role}
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {session.user.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {session.user.email}
                      </p>
                      <p className="mt-1 font-mono text-[10px] font-semibold uppercase text-cyan-700 dark:text-cyan-400">
                        {session.user.role === 'admin'
                          ? 'Fleet Administrator'
                          : session.user.role === 'owner'
                            ? 'Vehicle Owner'
                            : 'Fleet Driver'}
                      </p>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={openMyProfileModal}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <UserCog className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                        <span>Edit Profile Details</span>
                      </button>

                      {/* Dark Mode Option inside Profile Menu */}
                      <button
                        type="button"
                        onClick={() => setDarkMode((d) => !d)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          {darkMode ? (
                            <Sun className="h-4 w-4 text-amber-400" />
                          ) : (
                            <Moon className="h-4 w-4 text-slate-600" />
                          )}
                          <span>Dark Mode</span>
                        </span>
                        <span
                          className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                            darkMode ? 'bg-cyan-500 justify-end' : 'bg-slate-300 justify-start'
                          }`}
                        >
                          <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                        </span>
                      </button>

                      {session.user.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('admin');
                            setProfileMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <ShieldCheck className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                          <span>Admin Console</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 p-1.5">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main Viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {!fleet && loadingFleet ? (
              <div className="space-y-4">
                <div className="h-10 w-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[1, 2, 3].map((k) => (
                    <div key={k} className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  ))}
                </div>
              </div>
            ) : fleet ? (
              <>
                {activeTab === 'dashboard' && (
                  <DashboardView
                    role={session.user.role}
                    userName={session.user.name}
                    vehicles={fleet.vehicles}
                    drivers={fleet.drivers}
                    fuelRecords={fleet.fuelRecords}
                    maintenanceRecords={fleet.maintenanceRecords}
                    documents={fleet.documents}
                    activities={fleet.activities}
                    onNavigate={(tab) => setActiveTab(tab as TabId)}
                    onQuickAction={handleQuickAction}
                  />
                )}

                {activeTab === 'vehicles' && (
                  <VehiclesView
                    role={session.user.role}
                    vehicles={fleet.vehicles}
                    drivers={fleet.drivers}
                    fuelRecords={fleet.fuelRecords}
                    maintenanceRecords={fleet.maintenanceRecords}
                    documents={fleet.documents}
                    initialOpenCreate={quickModal === 'add-vehicle'}
                    onConsumeQuickAction={() => setQuickModal(null)}
                    onLocateVehicle={(vehicleId) => {
                      setTrackedVehicleId(vehicleId);
                      setActiveTab('tracking');
                    }}
                    onCreateVehicle={async (payload: Partial<Vehicle>) => {
                      await apiClient.createVehicle(payload);
                      await refreshFleet();
                      showToast('Vehicle registered successfully.');
                    }}
                    onUpdateVehicle={async (id: string, payload: Partial<Vehicle>) => {
                      await apiClient.updateVehicle(id, payload);
                      await refreshFleet();
                      showToast('Vehicle details updated.');
                    }}
                    onDeleteVehicle={async (id: string) => {
                      await apiClient.deleteVehicle(id);
                      await refreshFleet();
                      showToast('Vehicle deleted from registry.');
                    }}
                  />
                )}

                {activeTab === 'drivers' && (
                  <DriversView
                    role={session.user.role}
                    drivers={fleet.drivers}
                    vehicles={fleet.vehicles}
                    onCreateDriver={async (payload: Partial<Driver>) => {
                      await apiClient.createDriver(payload);
                      await refreshFleet();
                      showToast('Driver added to directory.');
                    }}
                    onUpdateDriver={async (id: string, payload: Partial<Driver>) => {
                      await apiClient.updateDriver(id, payload);
                      await refreshFleet();
                      showToast('Driver profile updated.');
                    }}
                    onDeleteDriver={async (id: string) => {
                      await apiClient.deleteDriver(id);
                      await refreshFleet();
                      showToast('Driver removed.');
                    }}
                  />
                )}

                {activeTab === 'tracking' && (
                  <TrackingView
                    initialTracking={fleet.tracking}
                    trips={fleet.trips}
                    darkMode={darkMode}
                    initialSelectedVehicleId={trackedVehicleId}
                    onUpdateTracking={async (vehicleId, payload) => {
                      await apiClient.updateVehicleTracking(vehicleId, payload);
                      await refreshFleet();
                      showToast('Vehicle Google Maps location updated.');
                    }}
                  />
                )}

                {activeTab === 'fuel' && (
                  <FuelView
                    role={session.user.role}
                    vehicles={fleet.vehicles}
                    fuelRecords={fleet.fuelRecords}
                    initialOpenCreate={quickModal === 'log-fuel'}
                    onConsumeQuickAction={() => setQuickModal(null)}
                    onCreateFuelRecord={async (payload: Partial<FuelRecord>) => {
                      await apiClient.createFuelRecord(payload);
                      await refreshFleet();
                      showToast('Fuel record logged.');
                    }}
                    onDeleteFuelRecord={async (id: string) => {
                      await apiClient.deleteFuelRecord(id);
                      await refreshFleet();
                      showToast('Fuel record removed.');
                    }}
                  />
                )}

                {activeTab === 'maintenance' && (
                  <MaintenanceView
                    role={session.user.role}
                    vehicles={fleet.vehicles}
                    maintenanceRecords={fleet.maintenanceRecords}
                    initialOpenCreate={quickModal === 'schedule-service'}
                    onConsumeQuickAction={() => setQuickModal(null)}
                    onCreateMaintenance={async (payload: Partial<MaintenanceRecord>) => {
                      await apiClient.createMaintenanceRecord(payload);
                      await refreshFleet();
                      showToast('Maintenance scheduled.');
                    }}
                    onUpdateMaintenance={async (id: string, payload: Partial<MaintenanceRecord>) => {
                      await apiClient.updateMaintenanceRecord(id, payload);
                      await refreshFleet();
                      showToast('Maintenance status updated.');
                    }}
                    onDeleteMaintenance={async (id: string) => {
                      await apiClient.deleteMaintenanceRecord(id);
                      await refreshFleet();
                      showToast('Maintenance record deleted.');
                    }}
                  />
                )}

                {activeTab === 'documents' && (
                  <DocumentsView
                    role={session.user.role}
                    vehicles={fleet.vehicles}
                    drivers={fleet.drivers}
                    documents={fleet.documents}
                    initialOpenCreate={quickModal === 'upload-doc'}
                    onConsumeQuickAction={() => setQuickModal(null)}
                    onCreateDocument={async (payload: Partial<FleetDocument>) => {
                      await apiClient.createDocument(payload);
                      await refreshFleet();
                      showToast('Document saved to compliance vault.');
                    }}
                    onDeleteDocument={async (id: string) => {
                      await apiClient.deleteDocument(id);
                      await refreshFleet();
                      showToast('Document deleted.');
                    }}
                  />
                )}

                {activeTab === 'analytics' && (
                  <AnalyticsView
                    vehicles={fleet.vehicles}
                    drivers={fleet.drivers}
                    fuelRecords={fleet.fuelRecords}
                    maintenanceRecords={fleet.maintenanceRecords}
                    documents={fleet.documents}
                    trips={fleet.trips}
                  />
                )}

                {activeTab === 'admin' && session.user.role === 'admin' && (
                  <AdminView
                    currentUser={session.user}
                    users={fleet.users || []}
                    vehicles={fleet.vehicles}
                    drivers={fleet.drivers}
                    fuelRecords={fleet.fuelRecords}
                    maintenanceRecords={fleet.maintenanceRecords}
                    documents={fleet.documents}
                    activities={fleet.activities}
                    onOpenEditMyProfile={openMyProfileModal}
                    onUpdateUser={async (
                      id: string,
                      payload: {
                        name?: string;
                        email?: string;
                        phone?: string;
                        status?: UserAccount['status'];
                        role?: UserRole;
                      }
                    ) => {
                      const res = await apiClient.updateAdminUser(id, payload);
                      if (res.user.id === session.user.id) {
                        setSession((prev) => (prev ? { ...prev, user: res.user } : prev));
                      }
                      await refreshFleet();
                      showToast('Account profile updated.');
                    }}
                    onNavigate={(tab) => setActiveTab(tab as TabId)}
                  />
                )}
              </>
            ) : null}
          </main>
        </div>
      </div>

      {/* Edit Profile Modal (Admin / Owner / Driver) */}
      {editProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B162C] text-white">
              <div>
                <span className="font-mono text-xs text-cyan-300 uppercase">
                  {session.user.role} Profile
                </span>
                <h2 className="font-display text-lg font-bold">Edit Your Profile</h2>
              </div>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMyProfile} className="p-6 space-y-4">
              {profileError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
                  {profileError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Password (Optional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={profilePassword}
                  onChange={(e) => setProfilePassword(e.target.value)}
                  placeholder="Leave blank to keep existing password"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Notifications Drawer */}
      <NotificationsPanel
        open={notificationsOpen}
        notifications={fleet?.notifications || []}
        onClose={() => setNotificationsOpen(false)}
        onMarkAllRead={async () => {
          await apiClient.markAllNotificationsRead();
          await refreshFleet();
        }}
        onSelectNotification={async (item: NotificationItem) => {
          await apiClient.markNotificationRead(item.id);
          await refreshFleet();
          setNotificationsOpen(false);
          setActiveTab((item.targetTab as TabId) || 'dashboard');
        }}
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-[#0B162C] dark:bg-slate-900 text-white px-4 py-3 text-xs font-semibold shadow-xl border border-cyan-500/40">
          {toast}
        </div>
      )}
    </div>
  );
}

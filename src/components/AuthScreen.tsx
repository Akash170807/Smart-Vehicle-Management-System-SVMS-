import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Truck,
  User,
  UserCheck,
} from 'lucide-react';
import { apiClient } from '../services/apiClient';
import type { AuthSession, AuthStatusResponse, UserRole } from '../types/svms';
import { SvmsLogo } from './SvmsLogo';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

const ROLE_META: Record<
  UserRole,
  { label: string; short: string; email: string; description: string }
> = {
  owner: {
    label: 'Vehicle Owner',
    short: 'Owner',
    email: 'owner@svms.io',
    description: 'Fleet registry, ₹ fuel & maintenance ledgers, Vahan/PUC compliance & analytics.',
  },
  admin: {
    label: 'Administrator',
    short: 'Admin',
    email: 'admin@svms.io',
    description: 'Full fleet oversight, user role governance, audit logs & platform configuration.',
  },
  driver: {
    label: 'Fleet Driver',
    short: 'Driver',
    email: 'driver@svms.io',
    description: 'Assigned vehicle status, trip manifests, refuel logging & licence readiness.',
  },
};

export function AuthScreen({ onAuthenticated, darkMode, onToggleDarkMode }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [loginRole, setLoginRole] = useState<UserRole>('owner');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    adminClaimed: true,
    adminPasscodeConfigured: false,
  });

  const [email, setEmail] = useState('owner@svms.io');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [registerRole, setRegisterRole] = useState<'owner' | 'driver'>('owner');
  const [showPassword, setShowPassword] = useState(false);

  // Admin first-run claim
  const [claimPassword, setClaimPassword] = useState('');

  // Forgot password flow
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [simulatedCodeHint, setSimulatedCodeHint] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    apiClient
      .getAuthStatus()
      .then((res) => setAuthStatus(res))
      .catch(() => {});
  }, []);

  const handleRoleSwitch = (role: UserRole) => {
    setLoginRole(role);
    setError(null);
    setNotice(null);
    setEmail(ROLE_META[role].email);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const session = await apiClient.login({
        email,
        password,
        role: loginRole,
      });
      apiClient.setToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await apiClient.claimAdmin(claimPassword);
      apiClient.setToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize admin credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoPreview = async (role: 'owner' | 'driver') => {
    setError(null);
    setLoading(true);
    try {
      const session = await apiClient.demoPreviewLogin(role);
      apiClient.setToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign in failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await apiClient.register({
        name,
        email,
        phone,
        password,
        role: registerRole,
      });
      apiClient.setToken(session.token);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await apiClient.requestPasswordReset(resetEmail);
      setSimulatedCodeHint(res.simulatedResetCode);
      setResetStep('confirm');
      setNotice('Verification code generated for your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate password reset');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.confirmPasswordReset({
        email: resetEmail,
        code: resetCode,
        newPassword,
      });
      setNotice(res.message);
      setMode('login');
      setEmail(resetEmail);
      setResetStep('request');
      setSimulatedCodeHint(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setLoading(false);
    }
  };

  const showAdminClaimForm =
    mode === 'login' && loginRole === 'admin' && !authStatus.adminClaimed;

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-[#F4F7FB] dark:bg-[#060D1A]">
      {/* Left Enterprise Brand & Indian Corridor Panel */}
      <aside className="relative lg:col-span-6 bg-[#07101F] text-white flex flex-col justify-between p-8 sm:p-10 lg:p-14 overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800">
        {!imgError ? (
          <img
            src="/src/assets/images/svms_fleet_hero_1797522205716.jpg"
            alt="Commercial vehicle fleet logistics depot at dusk"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#07101F] via-[#0E203E] to-[#083344]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#07101F]/75 via-[#07101F]/70 to-[#07101F]/95" />

        {/* Subtle Architectural Grid Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #38BDF8 1px, transparent 1px), linear-gradient(to bottom, #38BDF8 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <SvmsLogo />
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <MapPin className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
            <span>India Commercial Fleet Operations</span>
          </div>
        </div>

        {/* Center Hero Value Proposition */}
        <div className="relative z-10 max-w-xl my-10 lg:my-0 space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wide text-cyan-300">
              Smart Vehicle Management System
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl xl:text-[2.75rem] font-bold tracking-tight text-white leading-[1.12] text-balance">
              Command every Indian fleet asset, RTO compliance, and route ledger.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
              Centralize Vahan RC &amp; BS6 PUC renewals, Sarathi driving licences, Tata/Ashok Leyland workshop bays, and interactive Google Maps routing across Mumbai &amp; Navi Mumbai corridors.
            </p>
          </div>

          {/* Grounded Indian Corridor Summary */}
          <div className="rounded-xl border border-white/12 bg-[#0B162C]/80 backdrop-blur-sm p-5 space-y-4">
            <div className="flex items-center justify-between text-xs border-b border-white/10 pb-3">
              <span className="font-semibold text-white flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-cyan-400" />
                Active Network: Mumbai – Navi Mumbai Corridor
              </span>
              <span className="font-mono text-cyan-300 tabular-nums">MH-01 / 02 / 03 / 43 / 46</span>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-1">
              <div>
                <p className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums">
                  Google Maps
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  BKC, Worli, JNPT &amp; Airoli
                </p>
              </div>
              <div>
                <p className="font-mono text-lg sm:text-xl font-bold text-cyan-300 tabular-nums">
                  30-Day
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  RTO, PUC &amp; Insurance Alerts
                </p>
              </div>
              <div>
                <p className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums">
                  INR (₹) / CSV
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Fuel, Maintenance &amp; TCO
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Footer */}
        <div className="relative z-10 flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span>Role-Based Governance</span>
          <span aria-hidden="true">·</span>
          <span>Scrypt Password Security</span>
          <span aria-hidden="true">·</span>
          <span>Spring Boot 3 &amp; MySQL Architecture</span>
        </div>
      </aside>

      {/* Right Authentication Workspace */}
      <main className="lg:col-span-6 flex flex-col justify-between p-5 sm:p-8 lg:p-12 text-slate-900 dark:text-slate-100">
        {/* Top Utility Bar */}
        <div className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <SvmsLogo darkText={!darkMode} />
          </div>
          <div className="hidden lg:block text-xs font-medium text-slate-500 dark:text-slate-400">
            Enterprise Fleet Portal · India (IST)
          </div>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D182D] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500 transition-colors whitespace-nowrap"
            aria-label="Toggle color mode"
          >
            {darkMode ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>

        {/* Centered Auth Card */}
        <div className="w-full max-w-[460px] mx-auto my-8 bg-white dark:bg-[#0D182D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
          {mode !== 'forgot' && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 mb-6 border border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#0D182D] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setEmail('');
                  setPassword('');
                }}
                className={`flex-1 py-2 px-4 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#0D182D] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-5 rounded-xl border border-cyan-200 dark:border-cyan-900 bg-cyan-50 dark:bg-cyan-950/40 px-4 py-3 text-xs sm:text-sm text-cyan-900 dark:text-cyan-200">
              {notice}
            </div>
          )}

          {mode === 'login' && (
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Sign in to your workspace
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Choose your operational portal and verify your credentials.
              </p>

              {/* Role Portal Selector */}
              <div className="mt-5 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'owner', icon: Truck },
                    { id: 'admin', icon: ShieldCheck },
                    { id: 'driver', icon: UserCheck },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = loginRole === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleRoleSwitch(tab.id)}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-cyan-600 bg-cyan-50 dark:bg-cyan-950/60 text-cyan-900 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{ROLE_META[tab.id].short}</span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {ROLE_META[loginRole].description}
              </p>

              {showAdminClaimForm ? (
                <form onSubmit={handleAdminClaim} className="mt-5 space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      First-Run Administrator Setup
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Initialize credentials for{' '}
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        admin@svms.io
                      </span>{' '}
                      (Arjun Mehta) to unlock the Admin Console.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      New Administrator Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={claimPassword}
                        onChange={(e) => setClaimPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-11 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors disabled:opacity-60"
                  >
                    <span>{loading ? 'Initializing Admin...' : 'Set Password & Open Admin Panel'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Work Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.in"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setResetEmail(email);
                          setError(null);
                        }}
                        className="text-xs font-semibold text-cyan-700 dark:text-cyan-400 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-11 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors disabled:opacity-60"
                  >
                    <span>
                      {loading
                        ? 'Authenticating...'
                        : `Sign In as ${ROLE_META[loginRole].label}`}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}

              {/* Quick Sample Workspace Access */}
              <div className="mt-6">
                <div className="relative flex items-center justify-center mb-4">
                  <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                  <span className="px-3 bg-white dark:bg-[#0D182D] text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Or explore with sample Indian fleet
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoPreview('owner')}
                    className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 hover:border-cyan-500 hover:bg-cyan-50/60 dark:hover:bg-cyan-950/30 transition-colors"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Ananya Deshmukh
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Owner Portal Preview
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoPreview('driver')}
                    className="text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 hover:border-cyan-500 hover:bg-cyan-50/60 dark:hover:bg-cyan-950/30 transition-colors"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Rajesh Kulkarni
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Driver Portal Preview
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Register fleet account
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Create an owner or driver profile to manage vehicles and records.
              </p>

              <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Account Role
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRegisterRole('owner')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                        registerRole === 'owner'
                          ? 'border-cyan-600 bg-cyan-50 dark:bg-cyan-950/60 text-cyan-900 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Vehicle Owner
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegisterRole('driver')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                        registerRole === 'driver'
                          ? 'border-cyan-600 bg-cyan-50 dark:bg-cyan-950/60 text-cyan-900 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Fleet Driver
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Rohan Kulkarni"
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="rohan@bharatfleet.in"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Mobile Number
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98201 44120"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-11 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 text-white text-sm font-semibold hover:bg-cyan-700 transition-colors disabled:opacity-60"
                >
                  <span>{loading ? 'Creating Account...' : 'Register & Launch Dashboard'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {mode === 'forgot' && (
            <div>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setResetStep('request');
                  setError(null);
                  setNotice(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-4"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>

              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Reset Password
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Recover access to your registered SVMS fleet account.
              </p>

              {resetStep === 'request' ? (
                <form onSubmit={handleRequestReset} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Registered Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="owner@svms.io"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-[#0B162C] dark:bg-cyan-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-cyan-500 transition-colors"
                  >
                    {loading ? 'Generating Code...' : 'Send Verification Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmReset} className="mt-5 space-y-4">
                  {simulatedCodeHint && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs text-slate-700 dark:text-slate-300">
                      Simulated Verification Code:{' '}
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {simulatedCodeHint}
                      </span>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      6-Digit Verification Code
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="123456"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      New Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-11 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/25 focus:border-cyan-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl bg-cyan-600 text-white text-sm font-semibold hover:bg-cyan-700 transition-colors"
                  >
                    {loading ? 'Updating Password...' : 'Confirm Password Reset'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Bottom Quiet Compliance Line */}
        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
          Protected with per-user scrypt salts &amp; signed session tokens · India Fleet &amp; ₹ Ledger Ready
        </p>
      </main>
    </div>
  );
}

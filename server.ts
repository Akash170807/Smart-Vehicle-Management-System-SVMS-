import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { createInitialStore } from './server/initialData.ts';
import type { FleetStore, StoredUser } from './server/initialData.ts';
import type {
  Driver,
  FleetDocument,
  FuelRecord,
  MaintenanceRecord,
  NotificationItem,
  UserAccount,
  UserRole,
  Vehicle,
} from './src/types/svms.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'svms-store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function ensureStore(): FleetStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as FleetStore;
      if (
        parsed &&
        parsed.schemaVersion === 4 &&
        Array.isArray(parsed.vehicles) &&
        Array.isArray(parsed.users) &&
        parsed.vehicles[0]?.vin &&
        parsed.tracking?.[0]?.routeCoordinates &&
        parsed.vehicles[0]?.monthlyBudget >= 10000 &&
        parsed.vehicles[0]?.registrationNumber?.startsWith('MH-')
      ) {
        return parsed;
      }
      // Upgrade older store schema to enriched genuine dataset while preserving claimed admin hash
      const upgraded = createInitialStore();
      const oldAdmin = parsed?.users?.find((u) => u.role === 'admin' && u.passwordHash);
      if (oldAdmin) {
        const targetAdmin = upgraded.users.find((u) => u.role === 'admin');
        if (targetAdmin) {
          targetAdmin.passwordHash = oldAdmin.passwordHash;
          targetAdmin.passwordSalt = oldAdmin.passwordSalt;
        }
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(upgraded, null, 2), 'utf-8');
      return upgraded;
    } catch {
      // Fallback to fresh initial store if file is unreadable
    }
  }
  const initial = createInitialStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  return initial;
}

let store: FleetStore = ensureStore();

function saveStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_PATH);
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(password, storedSalt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function sanitizeUser(user: StoredUser): UserAccount {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    assignedDriverId: user.assignedDriverId,
  };
}

function signToken(payload: { userId: string; role: UserRole; exp: number }): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): { userId: string; role: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as {
      userId: string;
      role: UserRole;
      exp: number;
    };
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const decoded = verifyToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  const user = store.users.find((u) => u.id === decoded.userId);
  if (!user || user.status === 'Suspended') {
    res.status(403).json({ error: 'Account unavailable or suspended' });
    return;
  }
  req.currentUser = user;
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser || !roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}

function logActivity(user: UserAccount, action: string, entityType: string, summary: string): void {
  store.activities.unshift({
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorName: user.name,
    actorRole: user.role,
    action,
    entityType,
    summary,
    timestamp: new Date().toISOString(),
  });
  store.activities = store.activities.slice(0, 60);
}

function pushNotification(
  category: NotificationItem['category'],
  severity: NotificationItem['severity'],
  title: string,
  message: string,
  targetTab: string,
  relatedId?: string
): void {
  store.notifications.unshift({
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category,
    severity,
    title,
    message,
    targetTab,
    relatedId,
    createdAt: new Date().toISOString(),
    read: false,
  });
  store.notifications = store.notifications.slice(0, 50);
}

function isValidSafeString(val: unknown, maxLen = 160): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Auth status (check if admin password is claimed or configured via env)
app.get('/api/auth/status', (_req, res) => {
  const adminUser = store.users.find((u) => u.role === 'admin');
  const adminPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const adminClaimed = adminPasscodeConfigured || Boolean(adminUser?.passwordHash);
  res.json({ adminClaimed, adminPasscodeConfigured });
});

// One-time Admin Claim when ADMIN_PASSCODE env is unset and admin password hasn't been set yet
app.post('/api/auth/claim-admin', (req, res) => {
  const adminPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const adminUser = store.users.find((u) => u.role === 'admin');
  if (!adminUser) {
    res.status(500).json({ error: 'Admin profile missing' });
    return;
  }
  if (adminPasscodeConfigured || adminUser.passwordHash) {
    res.status(409).json({ error: 'Administrator credentials are already configured. Please sign in.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 6 || password.length > 100) {
    res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
    return;
  }
  const { hash, salt } = hashPassword(password);
  adminUser.passwordHash = hash;
  adminUser.passwordSalt = salt;
  saveStore();

  const token = signToken({ userId: adminUser.id, role: adminUser.role, exp: Date.now() + 1000 * 60 * 60 * 24 });
  res.json({ token, user: sanitizeUser(adminUser) });
});

// Email + Password Login
app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const requestedRole = typeof req.body?.role === 'string' ? (req.body.role as UserRole) : undefined;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status === 'Suspended') {
    res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    return;
  }
  if (requestedRole && user.role !== requestedRole) {
    res.status(403).json({
      error: `Account ${user.email} is registered as ${user.role.toUpperCase()}, not ${requestedRole.toUpperCase()}.`,
    });
    return;
  }

  // Env ADMIN_PASSCODE overrides any stored admin hash when set
  if (user.role === 'admin' && process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    const envPass = process.env.ADMIN_PASSCODE.trim();
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
  } else if (user.passwordHash && user.passwordSalt) {
    if (!verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
  } else {
    res.status(401).json({
      error:
        user.role === 'admin'
          ? 'Administrator account is not initialized yet. Set an initial admin password first.'
          : 'No password configured for this preview account. Use Demo Preview Sign-In or register a personal account.',
    });
    return;
  }

  const token = signToken({ userId: user.id, role: user.role, exp: Date.now() + 1000 * 60 * 60 * 24 });
  res.json({ token, user: sanitizeUser(user) });
});

// One-click Demo Preview Sign-In for non-admin sample accounts (Owner / Driver)
app.post('/api/auth/demo-preview', (req, res) => {
  const role = req.body?.role === 'driver' ? 'driver' : 'owner';
  const user = store.users.find((u) => u.isDemoPreview && u.role === role);
  if (!user) {
    res.status(404).json({ error: 'Demo preview account unavailable.' });
    return;
  }
  if (user.status === 'Suspended') {
    res.status(403).json({ error: 'Demo account is suspended.' });
    return;
  }
  const token = signToken({ userId: user.id, role: user.role, exp: Date.now() + 1000 * 60 * 60 * 24 });
  res.json({ token, user: sanitizeUser(user) });
});

// Registration (Owner or Driver)
app.post('/api/auth/register', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role: UserRole = req.body?.role === 'driver' ? 'driver' : 'owner';

  if (!isValidSafeString(name, 80) || !email.includes('@') || password.length < 6) {
    res.status(400).json({ error: 'Provide a valid name, email address, and password (min 6 characters).' });
    return;
  }
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const newUser: StoredUser = {
    id: `usr-${Date.now()}`,
    name,
    email,
    phone: phone || '+91 98200 00100',
    role,
    status: 'Active',
    createdAt: new Date().toISOString(),
    passwordHash: hash,
    passwordSalt: salt,
  };

  if (role === 'driver') {
    const newDriver: Driver = {
      id: `drv-${Date.now()}`,
      driverCode: `DRV-${Math.floor(1100 + Math.random() * 8800)}`,
      name,
      contactNumber: newUser.phone,
      email,
      licenceNumber: `MH02 ${20190000000 + Math.floor(Math.random() * 8999999)}`,
      licenceExpiryDate: '2028-06-30',
      assignedVehicleId: null,
      availabilityStatus: 'Available',
      safetyScore: 95,
      totalTrips: 0,
      onTimeRate: 100,
      createdAt: new Date().toISOString(),
    };
    store.drivers.push(newDriver);
    newUser.assignedDriverId = newDriver.id;
  }

  store.users.push(newUser);
  logActivity(sanitizeUser(newUser), 'USER_REGISTERED', 'User', `New ${role} account registered: ${email}`);
  saveStore();

  const token = signToken({ userId: newUser.id, role: newUser.role, exp: Date.now() + 1000 * 60 * 60 * 24 });
  res.status(201).json({ token, user: sanitizeUser(newUser) });
});

// Forgot password: request reset code (simulated email delivery in UI)
app.post('/api/auth/forgot-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.status(404).json({ error: 'No registered account found for that email address.' });
    return;
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  store.resetTokens[email] = {
    email,
    code,
    expiresAt: Date.now() + 1000 * 60 * 15,
  };
  saveStore();
  res.json({
    message: 'Reset verification code generated.',
    simulatedResetCode: code,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  const entry = store.resetTokens[email];
  if (!entry || entry.code !== code || Date.now() > entry.expiresAt) {
    res.status(400).json({ error: 'Invalid or expired verification code.' });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }
  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const { hash, salt } = hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  delete store.resetTokens[email];
  saveStore();
  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: sanitizeUser(req.currentUser!) });
});

// Edit current authenticated user's own profile (Admin, Owner, or Driver)
app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.currentUser!;
  const b = req.body || {};

  if (b.name !== undefined) {
    if (!isValidSafeString(b.name, 80)) {
      res.status(400).json({ error: 'Name must be between 1 and 80 characters.' });
      return;
    }
    user.name = b.name.trim();
  }

  if (b.email !== undefined) {
    const nextEmail = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    if (!nextEmail || !nextEmail.includes('@') || nextEmail.length > 120) {
      res.status(400).json({ error: 'Provide a valid email address.' });
      return;
    }
    if (store.users.some((u) => u.id !== user.id && u.email.toLowerCase() === nextEmail)) {
      res.status(409).json({ error: 'Another account already uses this email address.' });
      return;
    }
    user.email = nextEmail;
  }

  if (b.phone !== undefined) {
    if (!isValidSafeString(b.phone, 30)) {
      res.status(400).json({ error: 'Provide a valid phone number.' });
      return;
    }
    user.phone = b.phone.trim();
  }

  if (typeof b.newPassword === 'string' && b.newPassword.length > 0) {
    if (b.newPassword.length < 6 || b.newPassword.length > 100) {
      res.status(400).json({ error: 'New password must be between 6 and 100 characters.' });
      return;
    }
    const { hash, salt } = hashPassword(b.newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
  }

  if (user.assignedDriverId) {
    const drv = store.drivers.find((d) => d.id === user.assignedDriverId);
    if (drv) {
      drv.name = user.name;
      drv.email = user.email;
      drv.contactNumber = user.phone;
    }
  }

  logActivity(
    sanitizeUser(user),
    'PROFILE_UPDATED',
    'User',
    `${user.name} (${user.role}) updated profile details`
  );
  saveStore();
  res.json({ user: sanitizeUser(user) });
});

// Fleet State Bootstrap
app.get('/api/fleet', requireAuth, (req: AuthedRequest, res) => {
  const isAdmin = req.currentUser!.role === 'admin';
  res.json({
    vehicles: store.vehicles,
    drivers: store.drivers,
    fuelRecords: store.fuelRecords,
    maintenanceRecords: store.maintenanceRecords,
    documents: store.documents,
    trips: store.trips,
    tracking: store.tracking,
    notifications: store.notifications,
    activities: store.activities,
    users: isAdmin ? store.users.map(sanitizeUser) : undefined,
  });
});

// Vehicles CRUD
app.post('/api/vehicles', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const b = req.body || {};
  if (!isValidSafeString(b.registrationNumber, 32) || !isValidSafeString(b.name, 80) || !isValidSafeString(b.brand, 50)) {
    res.status(400).json({ error: 'Registration number, vehicle name, and brand are required.' });
    return;
  }
  const regUpper = b.registrationNumber.trim().toUpperCase();
  if (store.vehicles.some((v) => v.registrationNumber.toUpperCase() === regUpper)) {
    res.status(409).json({ error: `Vehicle ${regUpper} is already registered.` });
    return;
  }

  const now = new Date().toISOString();
  const lat = typeof b.lat === 'number' ? b.lat : 19.0653 + (Math.random() - 0.5) * 0.04;
  const lng = typeof b.lng === 'number' ? b.lng : 72.868 + (Math.random() - 0.5) * 0.04;
  const vehicle: Vehicle = {
    id: `veh-${Date.now()}`,
    registrationNumber: regUpper,
    vin: isValidSafeString(b.vin, 24) ? b.vin.trim().toUpperCase() : `MA1${Math.random().toString(36).slice(2, 16).toUpperCase()}`,
    name: b.name.trim(),
    brand: b.brand.trim(),
    model: isValidSafeString(b.model, 60) ? b.model.trim() : 'Standard',
    type: b.type || 'Car',
    manufacturingYear: Number(b.manufacturingYear) || 2025,
    fuelType: b.fuelType || 'Petrol',
    engineSpec: isValidSafeString(b.engineSpec, 80) ? b.engineSpec.trim() : undefined,
    insuranceProvider: isValidSafeString(b.insuranceProvider, 80) ? b.insuranceProvider.trim() : 'ICICI Lombard Commercial Motor',
    policyNumber: isValidSafeString(b.policyNumber, 40) ? b.policyNumber.trim().toUpperCase() : undefined,
    insuranceExpiryDate: b.insuranceExpiryDate || '2027-12-31',
    registrationExpiryDate: b.registrationExpiryDate || '2028-12-31',
    status: b.status || 'Active',
    assignedDriverId: b.assignedDriverId || null,
    odometer: Math.max(0, Number(b.odometer) || 0),
    homeDepot: isValidSafeString(b.homeDepot, 120) ? b.homeDepot.trim() : 'BKC Logistics Hub, Mumbai, MH',
    currentLocation: isValidSafeString(b.currentLocation, 120) ? b.currentLocation.trim() : 'BKC Logistics Hub, Mumbai, MH',
    lat,
    lng,
    monthlyBudget: Math.max(0, Number(b.monthlyBudget) || 35000),
    ownerId: req.currentUser!.id,
    createdAt: now,
    updatedAt: now,
  };

  if (vehicle.assignedDriverId) {
    const drv = store.drivers.find((d) => d.id === vehicle.assignedDriverId);
    if (drv) {
      drv.assignedVehicleId = vehicle.id;
    }
  }

  store.vehicles.unshift(vehicle);
  store.tracking.push({
    vehicleId: vehicle.id,
    registrationNumber: vehicle.registrationNumber,
    vehicleName: vehicle.name,
    vehicleType: vehicle.type,
    driverName: store.drivers.find((d) => d.id === vehicle.assignedDriverId)?.name || 'Unassigned',
    movementStatus: vehicle.status === 'Maintenance' ? 'In Service' : 'Parked',
    speedKmh: 0,
    headingDeg: 90,
    lastLocationName: 'SVMS BKC Central Hub, Mumbai',
    address: vehicle.currentLocation || 'G Block, Bandra Kurla Complex, Mumbai, MH 400051',
    destinationName: 'Vikhroli Godrej IT Park, Mumbai',
    destinationLatLng: { lat: 19.1016, lng: 72.9275 },
    lat,
    lng,
    mapX: 240 + Math.floor(Math.random() * 340),
    mapY: 160 + Math.floor(Math.random() * 180),
    routePoints: [
      { x: 240, y: 200 },
      { x: 350, y: 220 },
    ],
    routeCoordinates: [
      { lat, lng },
      { lat: 19.1016, lng: 72.9275 },
    ],
    lastUpdatedAt: now,
    fuelLevelPct: 85,
  });

  pushNotification(
    'Vehicle',
    'info',
    'New Vehicle Registered',
    `${vehicle.registrationNumber} (${vehicle.brand} ${vehicle.model}) added to the fleet.`,
    'vehicles',
    vehicle.id
  );
  logActivity(sanitizeUser(req.currentUser!), 'VEHICLE_ADDED', 'Vehicle', `Registered ${vehicle.registrationNumber} (${vehicle.name})`);
  saveStore();
  res.status(201).json({ vehicle });
});

app.put('/api/vehicles/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.vehicles.findIndex((v) => v.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Vehicle not found' });
    return;
  }
  const existing = store.vehicles[idx];
  const b = req.body || {};

  // Clear previous driver link if changed
  if (existing.assignedDriverId && existing.assignedDriverId !== b.assignedDriverId) {
    const oldDrv = store.drivers.find((d) => d.id === existing.assignedDriverId);
    if (oldDrv && oldDrv.assignedVehicleId === existing.id) {
      oldDrv.assignedVehicleId = null;
    }
  }
  if (b.assignedDriverId) {
    const newDrv = store.drivers.find((d) => d.id === b.assignedDriverId);
    if (newDrv) {
      newDrv.assignedVehicleId = existing.id;
    }
  }

  const updated: Vehicle = {
    ...existing,
    registrationNumber: isValidSafeString(b.registrationNumber, 32)
      ? b.registrationNumber.trim().toUpperCase()
      : existing.registrationNumber,
    name: isValidSafeString(b.name, 80) ? b.name.trim() : existing.name,
    brand: isValidSafeString(b.brand, 50) ? b.brand.trim() : existing.brand,
    model: isValidSafeString(b.model, 60) ? b.model.trim() : existing.model,
    type: b.type || existing.type,
    manufacturingYear: Number(b.manufacturingYear) || existing.manufacturingYear,
    fuelType: b.fuelType || existing.fuelType,
    insuranceExpiryDate: b.insuranceExpiryDate || existing.insuranceExpiryDate,
    registrationExpiryDate: b.registrationExpiryDate || existing.registrationExpiryDate,
    status: b.status || existing.status,
    assignedDriverId: b.assignedDriverId !== undefined ? b.assignedDriverId : existing.assignedDriverId,
    odometer: b.odometer !== undefined ? Math.max(0, Number(b.odometer)) : existing.odometer,
    monthlyBudget: b.monthlyBudget !== undefined ? Math.max(0, Number(b.monthlyBudget)) : existing.monthlyBudget,
    updatedAt: new Date().toISOString(),
  };

  store.vehicles[idx] = updated;
  const track = store.tracking.find((t) => t.vehicleId === updated.id);
  if (track) {
    track.registrationNumber = updated.registrationNumber;
    track.vehicleName = updated.name;
    track.vehicleType = updated.type;
    track.driverName = store.drivers.find((d) => d.id === updated.assignedDriverId)?.name || 'Unassigned';
    if (updated.status === 'Maintenance') {
      track.movementStatus = 'In Service';
      track.speedKmh = 0;
    }
  }

  logActivity(sanitizeUser(req.currentUser!), 'VEHICLE_UPDATED', 'Vehicle', `Updated ${updated.registrationNumber} (${updated.status})`);
  saveStore();
  res.json({ vehicle: updated });
});

app.delete('/api/vehicles/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.vehicles.findIndex((v) => v.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Vehicle not found' });
    return;
  }
  const [removed] = store.vehicles.splice(idx, 1);
  store.drivers.forEach((d) => {
    if (d.assignedVehicleId === removed.id) d.assignedVehicleId = null;
  });
  store.tracking = store.tracking.filter((t) => t.vehicleId !== removed.id);
  logActivity(sanitizeUser(req.currentUser!), 'VEHICLE_DELETED', 'Vehicle', `Removed vehicle ${removed.registrationNumber}`);
  saveStore();
  res.json({ ok: true });
});

// Update Live Tracking Pin / Destination (persist accurate Google Places coordinates)
app.patch('/api/tracking/:vehicleId', requireAuth, requireRole(['admin', 'owner', 'driver']), (req: AuthedRequest, res) => {
  const track = store.tracking.find((t) => t.vehicleId === req.params.vehicleId);
  if (!track) {
    res.status(404).json({ error: 'Vehicle tracking record not found' });
    return;
  }
  const b = req.body || {};

  if (b.lat !== undefined && b.lng !== undefined) {
    const lat = Number(b.lat);
    const lng = Number(b.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }
    track.lat = Number(lat.toFixed(6));
    track.lng = Number(lng.toFixed(6));
  }

  if (isValidSafeString(b.lastLocationName, 120)) {
    track.lastLocationName = b.lastLocationName.trim();
  }
  if (isValidSafeString(b.address, 240)) {
    track.address = b.address.trim();
  }

  if (isValidSafeString(b.destinationName, 160)) {
    track.destinationName = b.destinationName.trim();
  }
  if (b.destinationLatLng && typeof b.destinationLatLng === 'object') {
    const dLat = Number(b.destinationLatLng.lat);
    const dLng = Number(b.destinationLatLng.lng);
    if (Number.isFinite(dLat) && dLat >= -90 && dLat <= 90 && Number.isFinite(dLng) && dLng >= -180 && dLng <= 180) {
      track.destinationLatLng = {
        lat: Number(dLat.toFixed(6)),
        lng: Number(dLng.toFixed(6)),
      };
    }
  }

  track.routeCoordinates = [
    { lat: track.lat, lng: track.lng },
    { lat: track.destinationLatLng.lat, lng: track.destinationLatLng.lng },
  ];
  track.lastUpdatedAt = new Date().toISOString();

  const vehicle = store.vehicles.find((v) => v.id === track.vehicleId);
  if (vehicle) {
    vehicle.lat = track.lat;
    vehicle.lng = track.lng;
    vehicle.currentLocation = track.address;
    vehicle.updatedAt = track.lastUpdatedAt;
  }

  logActivity(
    sanitizeUser(req.currentUser!),
    'TRACKING_UPDATED',
    'Tracking',
    `Updated Google Maps pin for ${track.registrationNumber} -> ${track.lastLocationName}`
  );
  saveStore();
  res.json({ tracking: track });
});

// Drivers CRUD
app.post('/api/drivers', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const b = req.body || {};
  if (!isValidSafeString(b.name, 80) || !isValidSafeString(b.licenceNumber, 40)) {
    res.status(400).json({ error: 'Driver name and driving licence number are required.' });
    return;
  }
  const driver: Driver = {
    id: `drv-${Date.now()}`,
    driverCode: isValidSafeString(b.driverCode, 20) ? b.driverCode.trim().toUpperCase() : `DRV-${Math.floor(1100 + Math.random() * 8800)}`,
    name: b.name.trim(),
    contactNumber: isValidSafeString(b.contactNumber, 30) ? b.contactNumber.trim() : '+91 98200 00100',
    email: isValidSafeString(b.email, 100) ? b.email.trim().toLowerCase() : 'driver@svms.io',
    licenceNumber: b.licenceNumber.trim().toUpperCase(),
    licenceExpiryDate: b.licenceExpiryDate || '2028-01-01',
    assignedVehicleId: b.assignedVehicleId || null,
    availabilityStatus: b.availabilityStatus || 'Available',
    safetyScore: Number(b.safetyScore) || 95,
    totalTrips: Number(b.totalTrips) || 0,
    onTimeRate: Number(b.onTimeRate) || 98,
    createdAt: new Date().toISOString(),
  };

  if (driver.assignedVehicleId) {
    const veh = store.vehicles.find((v) => v.id === driver.assignedVehicleId);
    if (veh) veh.assignedDriverId = driver.id;
  }

  store.drivers.unshift(driver);
  logActivity(sanitizeUser(req.currentUser!), 'DRIVER_ADDED', 'Driver', `Added driver ${driver.name} (${driver.driverCode})`);
  saveStore();
  res.status(201).json({ driver });
});

app.put('/api/drivers/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.drivers.findIndex((d) => d.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Driver not found' });
    return;
  }
  const existing = store.drivers[idx];
  const b = req.body || {};

  if (existing.assignedVehicleId && existing.assignedVehicleId !== b.assignedVehicleId) {
    const oldVeh = store.vehicles.find((v) => v.id === existing.assignedVehicleId);
    if (oldVeh && oldVeh.assignedDriverId === existing.id) {
      oldVeh.assignedDriverId = null;
    }
  }
  if (b.assignedVehicleId) {
    const newVeh = store.vehicles.find((v) => v.id === b.assignedVehicleId);
    if (newVeh) {
      newVeh.assignedDriverId = existing.id;
    }
  }

  const updated: Driver = {
    ...existing,
    driverCode: isValidSafeString(b.driverCode, 20) ? b.driverCode.trim().toUpperCase() : existing.driverCode,
    name: isValidSafeString(b.name, 80) ? b.name.trim() : existing.name,
    contactNumber: isValidSafeString(b.contactNumber, 30) ? b.contactNumber.trim() : existing.contactNumber,
    email: isValidSafeString(b.email, 100) ? b.email.trim().toLowerCase() : existing.email,
    licenceNumber: isValidSafeString(b.licenceNumber, 40) ? b.licenceNumber.trim().toUpperCase() : existing.licenceNumber,
    licenceExpiryDate: b.licenceExpiryDate || existing.licenceExpiryDate,
    assignedVehicleId: b.assignedVehicleId !== undefined ? b.assignedVehicleId : existing.assignedVehicleId,
    availabilityStatus: b.availabilityStatus || existing.availabilityStatus,
  };

  store.drivers[idx] = updated;
  if (updated.assignedVehicleId) {
    const track = store.tracking.find((t) => t.vehicleId === updated.assignedVehicleId);
    if (track) track.driverName = updated.name;
  }
  logActivity(sanitizeUser(req.currentUser!), 'DRIVER_UPDATED', 'Driver', `Updated driver ${updated.name} (${updated.availabilityStatus})`);
  saveStore();
  res.json({ driver: updated });
});

app.delete('/api/drivers/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.drivers.findIndex((d) => d.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Driver not found' });
    return;
  }
  const [removed] = store.drivers.splice(idx, 1);
  store.vehicles.forEach((v) => {
    if (v.assignedDriverId === removed.id) v.assignedDriverId = null;
  });
  logActivity(sanitizeUser(req.currentUser!), 'DRIVER_DELETED', 'Driver', `Removed driver ${removed.name}`);
  saveStore();
  res.json({ ok: true });
});

// Fuel Records
app.post('/api/fuel', requireAuth, (req: AuthedRequest, res) => {
  const b = req.body || {};
  const veh = store.vehicles.find((v) => v.id === b.vehicleId);
  if (!veh) {
    res.status(400).json({ error: 'Select a valid vehicle.' });
    return;
  }
  const quantity = Math.max(0.1, Number(b.quantity) || 0);
  const costPerLitre = Math.max(0.01, Number(b.costPerLitre) || 0);
  const totalAmount = Number((quantity * costPerLitre).toFixed(2));
  const odometerReading = Math.max(0, Number(b.odometerReading) || veh.odometer);

  const record: FuelRecord = {
    id: `fuel-${Date.now()}`,
    vehicleId: veh.id,
    vehicleNumber: veh.registrationNumber,
    fuelType: b.fuelType || veh.fuelType,
    quantity,
    costPerLitre,
    totalAmount,
    date: b.date || new Date().toISOString().slice(0, 10),
    odometerReading,
    station: isValidSafeString(b.station, 80) ? b.station.trim() : 'Fleet Fuel Station',
    createdBy: req.currentUser!.name,
  };

  if (odometerReading > veh.odometer) {
    veh.odometer = odometerReading;
    veh.updatedAt = new Date().toISOString();
  }

  store.fuelRecords.unshift(record);
  logActivity(
    sanitizeUser(req.currentUser!),
    'FUEL_LOGGED',
    'Fuel',
    `Logged ${record.quantity} units (₹${record.totalAmount.toFixed(2)}) for ${veh.registrationNumber}`
  );
  saveStore();
  res.status(201).json({ fuelRecord: record });
});

app.delete('/api/fuel/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.fuelRecords.findIndex((f) => f.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Fuel record not found' });
    return;
  }
  store.fuelRecords.splice(idx, 1);
  saveStore();
  res.json({ ok: true });
});

// Maintenance Records
app.post('/api/maintenance', requireAuth, (req: AuthedRequest, res) => {
  const b = req.body || {};
  const veh = store.vehicles.find((v) => v.id === b.vehicleId);
  if (!veh || !isValidSafeString(b.serviceType, 90)) {
    res.status(400).json({ error: 'Valid vehicle and service type are required.' });
    return;
  }

  const record: MaintenanceRecord = {
    id: `mnt-${Date.now()}`,
    vehicleId: veh.id,
    vehicleNumber: veh.registrationNumber,
    serviceType: b.serviceType.trim(),
    serviceDate: b.serviceDate || new Date().toISOString().slice(0, 10),
    nextServiceDate: b.nextServiceDate || '2027-06-17',
    serviceCentre: isValidSafeString(b.serviceCentre, 80) ? b.serviceCentre.trim() : 'SVMS Certified Workshop',
    cost: Math.max(0, Number(b.cost) || 0),
    description: isValidSafeString(b.description, 400) ? b.description.trim() : 'Scheduled fleet inspection',
    status: b.status || 'Scheduled',
    createdAt: new Date().toISOString(),
  };

  if (record.status === 'In Progress') {
    veh.status = 'Maintenance';
  } else if (record.status === 'Completed' && veh.status === 'Maintenance') {
    veh.status = 'Active';
  }

  store.maintenanceRecords.unshift(record);
  if (record.status === 'Completed') {
    pushNotification(
      'Maintenance',
      'info',
      'Maintenance Completed',
      `${veh.registrationNumber} completed ${record.serviceType} at ${record.serviceCentre}.`,
      'maintenance',
      record.id
    );
  }
  logActivity(
    sanitizeUser(req.currentUser!),
    'MAINTENANCE_LOGGED',
    'Maintenance',
    `${record.status}: ${record.serviceType} for ${veh.registrationNumber}`
  );
  saveStore();
  res.status(201).json({ maintenanceRecord: record });
});

app.put('/api/maintenance/:id', requireAuth, (req: AuthedRequest, res) => {
  const idx = store.maintenanceRecords.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Maintenance record not found' });
    return;
  }
  const existing = store.maintenanceRecords[idx];
  const b = req.body || {};
  const updated: MaintenanceRecord = {
    ...existing,
    serviceType: isValidSafeString(b.serviceType, 90) ? b.serviceType.trim() : existing.serviceType,
    serviceDate: b.serviceDate || existing.serviceDate,
    nextServiceDate: b.nextServiceDate || existing.nextServiceDate,
    serviceCentre: isValidSafeString(b.serviceCentre, 80) ? b.serviceCentre.trim() : existing.serviceCentre,
    cost: b.cost !== undefined ? Math.max(0, Number(b.cost)) : existing.cost,
    description: isValidSafeString(b.description, 400) ? b.description.trim() : existing.description,
    status: b.status || existing.status,
  };

  store.maintenanceRecords[idx] = updated;
  const veh = store.vehicles.find((v) => v.id === updated.vehicleId);
  if (veh) {
    if (updated.status === 'In Progress') veh.status = 'Maintenance';
    if (updated.status === 'Completed' && veh.status === 'Maintenance') veh.status = 'Active';
  }
  if (existing.status !== 'Completed' && updated.status === 'Completed') {
    pushNotification(
      'Maintenance',
      'info',
      'Maintenance Completed',
      `${updated.vehicleNumber} completed ${updated.serviceType} (₹${updated.cost.toFixed(0)}).`,
      'maintenance',
      updated.id
    );
  }
  logActivity(
    sanitizeUser(req.currentUser!),
    'MAINTENANCE_UPDATED',
    'Maintenance',
    `Updated ${updated.vehicleNumber} service status to ${updated.status}`
  );
  saveStore();
  res.json({ maintenanceRecord: updated });
});

app.delete('/api/maintenance/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.maintenanceRecords.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Maintenance record not found' });
    return;
  }
  store.maintenanceRecords.splice(idx, 1);
  saveStore();
  res.json({ ok: true });
});

// Documents
app.post('/api/documents', requireAuth, (req: AuthedRequest, res) => {
  const b = req.body || {};
  if (!isValidSafeString(b.title, 120) || !isValidSafeString(b.documentNumber, 60)) {
    res.status(400).json({ error: 'Document title and number are required.' });
    return;
  }
  const relatedType = b.relatedType === 'driver' ? 'driver' : 'vehicle';
  let relatedLabel = 'Unassigned';
  if (relatedType === 'vehicle') {
    const v = store.vehicles.find((item) => item.id === b.relatedId);
    relatedLabel = v ? `${v.registrationNumber} · ${v.name}` : 'Fleet Vehicle';
  } else {
    const d = store.drivers.find((item) => item.id === b.relatedId);
    relatedLabel = d ? `${d.driverCode} · ${d.name}` : 'Fleet Driver';
  }

  const doc: FleetDocument = {
    id: `doc-${Date.now()}`,
    title: b.title.trim(),
    docType: b.docType || 'RC',
    relatedType,
    relatedId: b.relatedId || '',
    relatedLabel,
    documentNumber: b.documentNumber.trim().toUpperCase(),
    issueDate: b.issueDate || new Date().toISOString().slice(0, 10),
    expiryDate: b.expiryDate || '2027-12-31',
    fileName: isValidSafeString(b.fileName, 120) ? b.fileName.trim() : `${b.documentNumber.trim()}.pdf`,
    fileSizeKb: Math.max(24, Number(b.fileSizeKb) || 320),
    notes: typeof b.notes === 'string' ? b.notes.trim().slice(0, 300) : '',
    uploadedAt: new Date().toISOString(),
  };

  store.documents.unshift(doc);
  logActivity(sanitizeUser(req.currentUser!), 'DOCUMENT_UPLOADED', 'Document', `Uploaded ${doc.docType}: ${doc.title}`);
  saveStore();
  res.status(201).json({ document: doc });
});

app.delete('/api/documents/:id', requireAuth, requireRole(['admin', 'owner']), (req: AuthedRequest, res) => {
  const idx = store.documents.findIndex((d) => d.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  store.documents.splice(idx, 1);
  saveStore();
  res.json({ ok: true });
});

// Notifications
app.post('/api/notifications/mark-all-read', requireAuth, (_req, res) => {
  store.notifications.forEach((n) => {
    n.read = true;
  });
  saveStore();
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
  const item = store.notifications.find((n) => n.id === req.params.id);
  if (item) {
    item.read = true;
    saveStore();
  }
  res.json({ ok: true });
});

// Admin User Management (supports editing any user/admin profile, role, and status)
app.patch('/api/admin/users/:id', requireAuth, requireRole(['admin']), (req: AuthedRequest, res) => {
  const user = store.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const b = req.body || {};
  if (user.id === req.currentUser!.id && b.status === 'Suspended') {
    res.status(400).json({ error: 'Cannot suspend your active administrator account.' });
    return;
  }
  if (user.id === req.currentUser!.id && b.role && b.role !== 'admin') {
    res.status(400).json({ error: 'Cannot remove Administrator role from your active session.' });
    return;
  }

  if (b.name !== undefined) {
    if (!isValidSafeString(b.name, 80)) {
      res.status(400).json({ error: 'Name must be between 1 and 80 characters.' });
      return;
    }
    user.name = b.name.trim();
  }
  if (b.email !== undefined) {
    const nextEmail = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    if (!nextEmail || !nextEmail.includes('@') || nextEmail.length > 120) {
      res.status(400).json({ error: 'Provide a valid email address.' });
      return;
    }
    if (store.users.some((u) => u.id !== user.id && u.email.toLowerCase() === nextEmail)) {
      res.status(409).json({ error: 'Another account already uses this email address.' });
      return;
    }
    user.email = nextEmail;
  }
  if (b.phone !== undefined && isValidSafeString(b.phone, 30)) {
    user.phone = b.phone.trim();
  }
  if (b.status === 'Active' || b.status === 'Suspended') {
    user.status = b.status;
  }
  if (b.role && ['admin', 'owner', 'driver'].includes(b.role)) {
    user.role = b.role;
  }
  if (user.assignedDriverId) {
    const drv = store.drivers.find((d) => d.id === user.assignedDriverId);
    if (drv) {
      drv.name = user.name;
      drv.email = user.email;
      drv.contactNumber = user.phone;
    }
  }
  logActivity(
    sanitizeUser(req.currentUser!),
    'USER_UPDATED',
    'Admin',
    `Updated ${user.name} · ${user.email} (${user.role} · ${user.status})`
  );
  saveStore();
  res.json({ user: sanitizeUser(user) });
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SVMS server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SVMS server:', err);
  process.exit(1);
});

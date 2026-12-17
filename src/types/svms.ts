export type UserRole = 'admin' | 'owner' | 'driver';

export type UserAccountStatus = 'Active' | 'Suspended';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserAccountStatus;
  createdAt: string;
  assignedDriverId?: string;
}

export type VehicleType = 'Car' | 'Bike' | 'Bus' | 'Truck' | 'Van';
export type FuelType = 'Petrol' | 'Diesel' | 'Electric' | 'Hybrid';
export type VehicleStatus = 'Active' | 'Maintenance' | 'Idle' | 'Retired';
export type VehicleHealth = 'Good' | 'Average' | 'Needs Attention';

export interface Vehicle {
  id: string;
  registrationNumber: string;
  vin?: string;
  name: string;
  brand: string;
  model: string;
  type: VehicleType;
  manufacturingYear: number;
  fuelType: FuelType;
  engineSpec?: string;
  insuranceProvider?: string;
  policyNumber?: string;
  insuranceExpiryDate: string;
  registrationExpiryDate: string;
  status: VehicleStatus;
  assignedDriverId: string | null;
  odometer: number;
  avgEfficiency?: string;
  homeDepot?: string;
  currentLocation?: string;
  lat?: number;
  lng?: number;
  monthlyBudget: number;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export type DriverAvailability = 'Available' | 'On Trip' | 'Off Duty' | 'On Leave';

export interface Driver {
  id: string;
  driverCode: string;
  name: string;
  contactNumber: string;
  email: string;
  licenceNumber: string;
  licenceClass?: string;
  licenceExpiryDate: string;
  medicalCertExpiry?: string;
  homeTerminal?: string;
  yearsExperience?: number;
  assignedVehicleId: string | null;
  availabilityStatus: DriverAvailability;
  safetyScore: number;
  totalTrips: number;
  onTimeRate: number;
  createdAt: string;
}

export interface FuelRecord {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  fuelType: FuelType;
  quantity: number;
  costPerLitre: number;
  totalAmount: number;
  date: string;
  odometerReading: number;
  station: string;
  createdBy: string;
}

export type MaintenanceStatus = 'Scheduled' | 'In Progress' | 'Completed';

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  serviceType: string;
  serviceDate: string;
  nextServiceDate: string;
  serviceCentre: string;
  cost: number;
  description: string;
  status: MaintenanceStatus;
  createdAt: string;
}

export type DocumentType =
  | 'RC'
  | 'Insurance'
  | 'PUC'
  | 'Driving Licence'
  | 'Fitness Certificate';

export type DocumentStatus = 'Valid' | 'Expiring Soon' | 'Expired';

export interface FleetDocument {
  id: string;
  title: string;
  docType: DocumentType;
  relatedType: 'vehicle' | 'driver';
  relatedId: string;
  relatedLabel: string;
  documentNumber: string;
  issueDate: string;
  expiryDate: string;
  fileName: string;
  fileSizeKb: number;
  notes: string;
  uploadedAt: string;
}

export interface TripHistoryEntry {
  id: string;
  vehicleId: string;
  driverName: string;
  origin: string;
  destination: string;
  originAddress?: string;
  destinationAddress?: string;
  distanceKm: number;
  durationMin: number;
  avgSpeedKmh: number;
  date: string;
  status: 'Completed' | 'In Progress';
}

export type MovementStatus = 'Moving' | 'Parked' | 'Idling' | 'In Service';

export interface VehicleTrackingState {
  vehicleId: string;
  registrationNumber: string;
  vehicleName: string;
  vehicleType: VehicleType;
  driverName: string;
  movementStatus: MovementStatus;
  speedKmh: number;
  headingDeg: number;
  lastLocationName: string;
  address: string;
  destinationName: string;
  destinationLatLng: { lat: number; lng: number };
  lat: number;
  lng: number;
  mapX: number;
  mapY: number;
  routePoints: Array<{ x: number; y: number }>;
  routeCoordinates: Array<{ lat: number; lng: number }>;
  lastUpdatedAt: string;
  fuelLevelPct: number;
}

export type NotificationCategory =
  | 'Service'
  | 'Insurance'
  | 'Registration'
  | 'PUC'
  | 'Licence'
  | 'Maintenance'
  | 'Vehicle';

export type NotificationSeverity = 'info' | 'warning' | 'critical';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  targetTab: string;
  relatedId?: string;
  createdAt: string;
  read: boolean;
}

export interface ActivityLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  summary: string;
  timestamp: string;
}

export interface AuthSession {
  token: string;
  user: UserAccount;
}

export interface AuthStatusResponse {
  adminClaimed: boolean;
  adminPasscodeConfigured: boolean;
}

export interface FleetStatePayload {
  vehicles: Vehicle[];
  drivers: Driver[];
  fuelRecords: FuelRecord[];
  maintenanceRecords: MaintenanceRecord[];
  documents: FleetDocument[];
  trips: TripHistoryEntry[];
  tracking: VehicleTrackingState[];
  notifications: NotificationItem[];
  activities: ActivityLog[];
  users?: UserAccount[];
}

export type UserRoleName = 'super_admin' | 'admin' | 'dealer' | 'customer';

export interface AuthUser {
  id: number;
  uid: string | null;
  username?: string | null;
  transportId?: string | null;
  email: string;
  fullName: string;
  roleName: UserRoleName;
  dealerId: number | null;
  customerId: number | null;
}

export interface LogoConfig {
  id: number;
  slotNumber: number;
  label: string;
  fileName: string;
  mimeType: string;
  imageDataUrl: string;
  isEnabled: boolean;
  showOnWebsite: boolean;
  showOnCertificate: boolean;
  showOnDashboard: boolean;
  showOnInvoice: boolean;
  showOnReports: boolean;
  updatedAt?: string;
}

export interface CustomerRecord {
  id: number;
  dealerId: number | null;
  username?: string | null;
  customerName: string;
  companyName: string;
  mobile: string;
  alternateNumber: string | null;
  email: string;
  address: string;
  state: string;
  city: string;
  gstNumber: string | null;
  timezone?: string | null;
  inactiveTimeHours?: number | null;
  language?: string | null;
  subscriptionStartDate?: string | null;
  subscriptionDueDate?: string | null;
  subscriptionExtendDate?: string | null;
  subscriptionExpiryCount?: number | null;
  maxPoiRadiusKm?: number | null;
  minAddressDistanceKm?: number | null;
  dataRestrictionDays?: number | null;
  status: string;
  createdAt: string;
}

export interface DealerRecord {
  id: number;
  dealerCode: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  alternateMobile: string | null;
  email: string;
  address: string;
  city: string;
  state: string;
  gstNumber: string | null;
  canGenerateCertificate: boolean;
  commissionRate: string;
  status: string;
  createdAt: string;
}

export interface VehicleRecord {
  id: number;
  customerId: number;
  dealerId: number | null;
  registrationNumber: string;
  vehicleType: string;
  vehicleCategory: string;
  ownerName: string;
  chassisNumber: string;
  engineNumber: string;
  vehicleModel: string;
  state: string;
  permitNumber: string | null;
  permitType: string | null;
  permitValidity: string | null;
  fitnessValidity: string | null;
  createdAt: string;
}

export interface GpsDeviceRecord {
  id: number;
  imei: string;
  serialNumber: string;
  manufacturer: string;
  model: string;
  simNumber: string;
  simProvider: string;
  installationDate: string;
  activationDate: string;
  validityDate: string;
  status: string;
  vehicleId: number | null;
  customerId: number | null;
  dealerId: number | null;
  isDemo: boolean;
  createdAt: string;
}

export interface CertificateRecord {
  id: number;
  certificateNumber: string;
  customerId: number;
  vehicleId: number;
  deviceId: number;
  dealerId: number | null;
  installationDate: string;
  validFromDate: string;
  validTillDate: string;
  status: 'ACTIVE' | 'EXPIRING SOON' | 'EXPIRED';
  daysLeft: number;
  qrVerifyToken: string;
  selectedLogoSlots: number[];
  authorizedSignatory: string;
  rtoCode: string;
  remarks: string | null;
  customer: CustomerRecord | null;
  vehicle: VehicleRecord | null;
  device: GpsDeviceRecord | null;
  activeLogos: LogoConfig[];
}

export interface TrackingPoint {
  id: number;
  deviceId: number;
  vehicleId: number;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  ignitionOn: boolean;
  batteryVoltage: number;
  satelliteCount: number;
  locationName: string;
  isDemo: boolean;
  recordedAt: string;
}

export interface GeofenceRecord {
  id: number;
  vehicleId: number | null;
  customerId: number | null;
  name: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  isActive: boolean;
}

export interface LiveFleetItem {
  vehicle: VehicleRecord;
  device: GpsDeviceRecord | null;
  customer: CustomerRecord | null;
  latestPosition: TrackingPoint | null;
  geofences: GeofenceRecord[];
}

export interface AlertRecord {
  id: number;
  vehicleId: number | null;
  deviceId: number | null;
  customerId: number | null;
  certificateId: number | null;
  alertType: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  latitude: number | null;
  longitude: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  customerId: number;
  dealerId: number | null;
  vehicleId: number | null;
  invoiceNumber: string;
  amount: string;
  gstAmount: string;
  totalAmount: string;
  paymentMode: string;
  transactionRef: string;
  paymentStatus: string;
  purpose: string;
  paidAt: string;
  customer?: CustomerRecord | null;
  vehicle?: VehicleRecord | null;
}

export interface GpsProviderRecord {
  id: number;
  providerName: string;
  protocolType: string;
  baseUrl: string;
  hasApiKey: boolean;
  hasWebhookSecret: boolean;
  pollingIntervalSec: number;
  isActive: boolean;
  isDemoMode: boolean;
  lastSyncAt: string | null;
}

export interface AuditLogRecord {
  id: number;
  userEmail: string;
  roleName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  createdAt: string;
}

import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'super_admin' | 'admin' | 'dealer' | 'customer'
  displayName: text('display_name').notNull(),
  description: text('description'),
  permissions: jsonb('permissions').$type<string[]>().default([]).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const dealers = pgTable('dealers', {
  id: serial('id').primaryKey(),
  dealerCode: text('dealer_code').notNull().unique(),
  companyName: text('company_name').notNull(),
  contactPerson: text('contact_person').notNull(),
  mobile: text('mobile').notNull(),
  alternateMobile: text('alternate_mobile'),
  email: text('email').notNull().unique(),
  address: text('address').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  gstNumber: text('gst_number'),
  canGenerateCertificate: boolean('can_generate_certificate').default(true).notNull(),
  commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }).default('12.00').notNull(),
  status: text('status').default('active').notNull(), // 'pending' | 'active' | 'suspended'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  username: text('username'),
  customerName: text('customer_name').notNull(),
  companyName: text('company_name').notNull(),
  mobile: text('mobile').notNull(),
  alternateNumber: text('alternate_number'),
  email: text('email').notNull(),
  address: text('address').notNull(),
  state: text('state').notNull(),
  city: text('city').notNull(),
  gstNumber: text('gst_number'),
  timezone: text('timezone').default('(GMT+5:30) Asia/Calcutta'),
  inactiveTimeHours: integer('inactive_time_hours').default(12),
  language: text('language').default('English'),
  subscriptionStartDate: text('subscription_start_date'),
  subscriptionDueDate: text('subscription_due_date'),
  subscriptionExtendDate: text('subscription_extend_date'),
  subscriptionExpiryCount: integer('subscription_expiry_count').default(10),
  maxPoiRadiusKm: doublePrecision('max_poi_radius_km'),
  minAddressDistanceKm: doublePrecision('min_address_distance_km'),
  dataRestrictionDays: integer('data_restriction_days'),
  status: text('status').default('active').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID (optional when signed in via email/password)
  username: text('username'),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  mobile: text('mobile'),
  roleId: integer('role_id').references(() => roles.id, { onDelete: 'restrict' }),
  roleName: text('role_name').default('customer').notNull(), // 'super_admin' | 'admin' | 'dealer' | 'customer'
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').default(true).notNull(),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const vehicles = pgTable('vehicles', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  registrationNumber: text('registration_number').notNull().unique(),
  vehicleType: text('vehicle_type').notNull(), // Truck, Bus, Tipper, Trailer, Cab, LCV
  vehicleCategory: text('vehicle_category').notNull(), // Goods Carrier, Passenger, Hazmat, School Bus
  ownerName: text('owner_name').notNull(),
  chassisNumber: text('chassis_number').notNull(),
  engineNumber: text('engine_number').notNull(),
  vehicleModel: text('vehicle_model').notNull(),
  state: text('state').notNull(),
  permitNumber: text('permit_number'),
  permitType: text('permit_type'), // National Permit, State Permit, Contract Carriage
  permitValidity: text('permit_validity'), // YYYY-MM-DD
  fitnessValidity: text('fitness_validity'), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gpsProviders = pgTable('gps_providers', {
  id: serial('id').primaryKey(),
  providerName: text('provider_name').notNull(),
  protocolType: text('protocol_type').notNull(), // 'REST_API' | 'AIS140_TCP' | 'TRACCAR_API' | 'CUSTOM_WEBHOOK'
  baseUrl: text('base_url').notNull(),
  apiKeyEncrypted: text('api_key_encrypted'),
  webhookSecret: text('webhook_secret'),
  pollingIntervalSec: integer('polling_interval_sec').default(15).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  isDemoMode: boolean('is_demo_mode').default(true).notNull(),
  lastSyncAt: timestamp('last_sync_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gpsDevices = pgTable('gps_devices', {
  id: serial('id').primaryKey(),
  imei: text('imei').notNull().unique(),
  serialNumber: text('serial_number').notNull().unique(),
  manufacturer: text('manufacturer').notNull(),
  model: text('model').notNull(),
  simNumber: text('sim_number').notNull(),
  simProvider: text('sim_provider').default('Airtel M2M').notNull(),
  installationDate: text('installation_date').notNull(), // YYYY-MM-DD
  activationDate: text('activation_date').notNull(), // YYYY-MM-DD
  validityDate: text('validity_date').notNull(), // YYYY-MM-DD
  status: text('status').default('active').notNull(), // 'active' | 'inactive' | 'expired' | 'stock'
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  apiProviderId: integer('api_provider_id').references(() => gpsProviders.id, { onDelete: 'set null' }),
  isDemo: boolean('is_demo').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  certificateNumber: text('certificate_number').notNull().unique(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  vehicleId: integer('vehicle_id')
    .references(() => vehicles.id, { onDelete: 'cascade' })
    .notNull(),
  deviceId: integer('device_id')
    .references(() => gpsDevices.id, { onDelete: 'cascade' })
    .notNull(),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  generatedByUserId: integer('generated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  installationDate: text('installation_date').notNull(),
  validFromDate: text('valid_from_date').notNull(),
  validTillDate: text('valid_till_date').notNull(),
  status: text('status').default('ACTIVE').notNull(), // 'ACTIVE' | 'EXPIRING SOON' | 'EXPIRED'
  qrVerifyToken: text('qr_verify_token').notNull().unique(),
  selectedLogoSlots: jsonb('selected_logo_slots').$type<number[]>().default([1]).notNull(),
  authorizedSignatory: text('authorized_signatory').default('Akshay (Founder & Director)').notNull(),
  rtoCode: text('rto_code').default('HR-26 Gurgaon').notNull(),
  remarks: text('remarks'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const certificateLogos = pgTable('certificate_logos', {
  id: serial('id').primaryKey(),
  slotNumber: integer('slot_number').notNull().unique(), // 1, 2, 3, 4
  label: text('label').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  imageDataUrl: text('image_data_url').notNull(),
  isEnabled: boolean('is_enabled').default(true).notNull(),
  showOnWebsite: boolean('show_on_website').default(false).notNull(),
  showOnCertificate: boolean('show_on_certificate').default(true).notNull(),
  showOnDashboard: boolean('show_on_dashboard').default(false).notNull(),
  showOnInvoice: boolean('show_on_invoice').default(false).notNull(),
  showOnReports: boolean('show_on_reports').default(false).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const gpsTrackingData = pgTable('gps_tracking_data', {
  id: serial('id').primaryKey(),
  deviceId: integer('device_id')
    .references(() => gpsDevices.id, { onDelete: 'cascade' })
    .notNull(),
  vehicleId: integer('vehicle_id')
    .references(() => vehicles.id, { onDelete: 'cascade' })
    .notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  speed: doublePrecision('speed').default(0).notNull(),
  heading: doublePrecision('heading').default(0).notNull(),
  ignitionOn: boolean('ignition_on').default(true).notNull(),
  batteryVoltage: doublePrecision('battery_voltage').default(24.2).notNull(),
  satelliteCount: integer('satellite_count').default(11).notNull(),
  locationName: text('location_name').notNull(),
  isDemo: boolean('is_demo').default(true).notNull(),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

export const geofences = pgTable('geofences', {
  id: serial('id').primaryKey(),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'cascade' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  centerLat: doublePrecision('center_lat').notNull(),
  centerLng: doublePrecision('center_lng').notNull(),
  radiusMeters: integer('radius_meters').default(5000).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const alerts = pgTable('alerts', {
  id: serial('id').primaryKey(),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'cascade' }),
  deviceId: integer('device_id').references(() => gpsDevices.id, { onDelete: 'set null' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'cascade' }),
  certificateId: integer('certificate_id').references(() => certificates.id, { onDelete: 'cascade' }),
  alertType: text('alert_type').notNull(), // 'PANIC_SOS' | 'OVERSPEED' | 'GEOFENCE_BREACH' | 'EXPIRY_30_DAYS' | 'EXPIRY_15_DAYS' | 'EXPIRY_7_DAYS' | 'EXPIRED'
  severity: text('severity').default('warning').notNull(), // 'critical' | 'warning' | 'info'
  message: text('message').notNull(),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  isRead: boolean('is_read').default(false).notNull(),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
  invoiceNumber: text('invoice_number').notNull().unique(),
  amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
  gstAmount: numeric('gst_amount', { precision: 10, scale: 2 }).notNull(),
  totalAmount: numeric('total_amount', { precision: 10, scale: 2 }).notNull(),
  paymentMode: text('payment_mode').notNull(), // 'UPI' | 'NEFT' | 'Card' | 'Dealer Wallet'
  transactionRef: text('transaction_ref').notNull(),
  paymentStatus: text('payment_status').default('paid').notNull(), // 'paid' | 'pending' | 'failed'
  purpose: text('purpose').notNull(), // 'fitment' | 'renewal' | 'subscription'
  paidAt: timestamp('paid_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  vehicleId: integer('vehicle_id')
    .references(() => vehicles.id, { onDelete: 'cascade' })
    .notNull(),
  customerId: integer('customer_id')
    .references(() => customers.id, { onDelete: 'cascade' })
    .notNull(),
  deviceId: integer('device_id')
    .references(() => gpsDevices.id, { onDelete: 'cascade' })
    .notNull(),
  planName: text('plan_name').notNull(),
  billingCycle: text('billing_cycle').default('annual').notNull(),
  amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  status: text('status').default('active').notNull(), // 'active' | 'expiring_soon' | 'expired'
  autoRenew: boolean('auto_renew').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'cascade' }),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'cascade' }),
  docType: text('doc_type').notNull(), // 'RC' | 'PERMIT' | 'FITNESS' | 'GST' | 'AADHAAR_PAN' | 'INSURANCE'
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileDataUrl: text('file_data_url').notNull(),
  uploadedByUserId: integer('uploaded_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  userEmail: text('user_email').notNull(),
  roleName: text('role_name').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactInquiries = pgTable('contact_inquiries', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  companyName: text('company_name'),
  mobile: text('mobile').notNull(),
  email: text('email'),
  serviceInterest: text('service_interest').notNull(),
  city: text('city'),
  message: text('message').notNull(),
  status: text('status').default('new').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const trackingCoins = pgTable('tracking_coins', {
  id: serial('id').primaryKey(),
  coinCode: text('coin_code').notNull().unique(),
  coinType: text('coin_type').notNull(), // 'AIS140_ANNUAL' | 'FLEET_PRO_ANNUAL' | 'SIM_RENEWAL'
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
  deviceId: integer('device_id').references(() => gpsDevices.id, { onDelete: 'set null' }),
  status: text('status').default('distributed').notNull(), // 'attached' | 'distributed' | 'detached' | 'expired'
  attachedAt: text('attached_at'),
  detachedAt: text('detached_at'),
  expiryDate: text('expiry_date').notNull(),
  detachedReason: text('detached_reason'),
  remarks: text('remarks'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deviceCommands = pgTable('device_commands', {
  id: serial('id').primaryKey(),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'cascade' }).notNull(),
  deviceId: integer('device_id').references(() => gpsDevices.id, { onDelete: 'cascade' }).notNull(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  commandType: text('command_type').notNull(), // 'CHECK_LOCATION' | 'IMMOBILIZE' | 'RESUME_ENGINE' | 'SET_OVERSPEED' | 'SOS_TEST'
  commandPayload: text('command_payload').notNull(),
  channel: text('channel').default('GPRS').notNull(), // 'GPRS' | 'SMS'
  deliveryStatus: text('delivery_status').default('acknowledged').notNull(), // 'acknowledged' | 'sent' | 'failed'
  responseText: text('response_text'),
  sentByEmail: text('sent_by_email').notNull(),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
});

export const subscriptionEvents = pgTable('subscription_events', {
  id: serial('id').primaryKey(),
  subscriptionId: integer('subscription_id').references(() => subscriptions.id, { onDelete: 'cascade' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'cascade' }).notNull(),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'cascade' }).notNull(),
  dealerId: integer('dealer_id').references(() => dealers.id, { onDelete: 'set null' }),
  previousPlan: text('previous_plan').notNull(),
  newPlan: text('new_plan').notNull(),
  eventType: text('event_type').notNull(), // 'CHANGED' | 'EXPIRED' | 'RENEWED'
  oldEndDate: text('old_end_date').notNull(),
  newEndDate: text('new_end_date').notNull(),
  changedByEmail: text('changed_by_email').notNull(),
  remarks: text('remarks'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const googleMapApiLogs = pgTable('google_map_api_logs', {
  id: serial('id').primaryKey(),
  apiService: text('api_service').notNull(), // 'Maps JavaScript API' | 'AdvancedMarkerElement' | 'Route Polyline' | 'Geofence Overlay'
  endpointTag: text('endpoint_tag').notNull(),
  vehicleId: integer('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  requestCount: integer('request_count').default(1).notNull(),
  statusCode: integer('status_code').default(200).notNull(),
  latencyMs: integer('latency_ms').default(85).notNull(),
  recordedDate: text('recorded_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Drizzle Relations
export const dealersRelations = relations(dealers, ({ many }) => ({
  customers: many(customers),
  vehicles: many(vehicles),
  devices: many(gpsDevices),
  certificates: many(certificates),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  dealer: one(dealers, {
    fields: [customers.dealerId],
    references: [dealers.id],
  }),
  vehicles: many(vehicles),
  devices: many(gpsDevices),
  certificates: many(certificates),
  payments: many(payments),
  documents: many(documents),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  customer: one(customers, {
    fields: [vehicles.customerId],
    references: [customers.id],
  }),
  dealer: one(dealers, {
    fields: [vehicles.dealerId],
    references: [dealers.id],
  }),
  devices: many(gpsDevices),
  certificates: many(certificates),
  trackingData: many(gpsTrackingData),
  alerts: many(alerts),
}));

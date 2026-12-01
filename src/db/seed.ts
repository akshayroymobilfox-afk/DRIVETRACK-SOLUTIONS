import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  alerts,
  certificateLogos,
  certificates,
  customers,
  dealers,
  deviceCommands,
  geofences,
  googleMapApiLogs,
  gpsDevices,
  gpsProviders,
  gpsTrackingData,
  payments,
  roles,
  subscriptionEvents,
  subscriptions,
  trackingCoins,
  vehicles,
} from './schema.ts';

function isoOffsetDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const DEFAULT_SVG_LOGO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64" fill="none">
      <rect width="64" height="64" rx="14" fill="#0B1E3B"/>
      <path d="M32 10L51 17V31C51 43 43 52 32 55C21 52 13 43 13 31V17L32 10Z" fill="#112C54" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="32" cy="24" r="6" fill="#16A34A"/>
      <path d="M20 42C26 37 30 33 34 32C38 31 41 34 44 38" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
      <text x="76" y="30" font-family="Arial,sans-serif" font-weight="800" font-size="18" fill="#0B1E3B">DRIVETRACK</text>
      <text x="76" y="48" font-family="Arial,sans-serif" font-weight="600" font-size="11" fill="#15803D">SOLUTIONS · AIS-140</text>
    </svg>`
  );

const PARTNER_CERT_SEAL_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 64" fill="none">
      <rect x="2" y="2" width="176" height="60" rx="10" fill="#F8FAFC" stroke="#0B1E3B" stroke-width="2"/>
      <circle cx="32" cy="32" r="18" fill="#15803D"/>
      <path d="M24 32L30 38L41 26" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="60" y="29" font-family="Arial,sans-serif" font-weight="700" font-size="13" fill="#0B1E3B">AIS-140 CERTIFIED</text>
      <text x="60" y="45" font-family="Arial,sans-serif" font-weight="600" font-size="10" fill="#475569">ARAI / ICAT APPROVED</text>
    </svg>`
  );

let seededPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seededPromise) return seededPromise;
  seededPromise = runSeed().catch((err) => {
    seededPromise = null;
    console.error('Seed check error:', err);
  });
  return seededPromise;
}

const OFFICIAL_LOGO_PATH = '/assets/aistudio/WhatsApp_Image_2026-12-01_at_12.19.30_83b991e0.jpeg';

async function runSeed(): Promise<void> {
  const [{ value: roleCount }] = await db.select({ value: count() }).from(roles);
  if (Number(roleCount) > 0) {
    // Upgrade legacy default SVG slot 1 logo to the user's official uploaded DriveTrack logo
    const slot1 = await db
      .select()
      .from(certificateLogos)
      .where(eq(certificateLogos.slotNumber, 1))
      .limit(1);
    if (slot1.length > 0 && slot1[0].fileName === 'drivetrack-primary.svg') {
      await db
        .update(certificateLogos)
        .set({
          label: 'LOGO 1 — DriveTrack Official Brand Mark',
          fileName: 'drivetrack-official-logo.jpeg',
          mimeType: 'image/jpeg',
          imageDataUrl: OFFICIAL_LOGO_PATH,
          updatedAt: new Date(),
        })
        .where(eq(certificateLogos.slotNumber, 1));
    }
    await ensureExtendedReportSeedData();
    return;
  }

  // 1. Roles
  await db.insert(roles).values([
    {
      name: 'super_admin',
      displayName: 'Super Admin',
      description: 'Complete platform authority including logo management, API keys, dealers, audit logs, and RBAC.',
      permissions: ['all'],
    },
    {
      name: 'admin',
      displayName: 'Admin',
      description: 'Operational administrator for customers, vehicles, GPS devices, certificates, and reports.',
      permissions: ['customers', 'vehicles', 'devices', 'certificates', 'tracking', 'alerts', 'reports', 'dealers'],
    },
    {
      name: 'dealer',
      displayName: 'Authorized Dealer',
      description: 'Isolated partner portal for dealer-owned customers, vehicles, device mapping, and authorized certificates.',
      permissions: ['dealer_customers', 'dealer_vehicles', 'dealer_devices', 'dealer_certificates', 'dealer_tracking'],
    },
    {
      name: 'customer',
      displayName: 'Fleet Customer',
      description: 'Vehicle owner portal and mobile PWA for live tracking, history, certificates, and alerts.',
      permissions: ['customer_vehicles', 'customer_tracking', 'customer_certificates', 'customer_alerts'],
    },
  ]);

  // 2. Dealers
  const insertedDealers = await db
    .insert(dealers)
    .values([
      {
        dealerCode: 'DTS-DLR-MH01',
        companyName: 'Sahyadri FleetTech Associates',
        contactPerson: 'Vikram Deshmukh',
        mobile: '+91 98220 45120',
        alternateMobile: '+91 98220 45121',
        email: 'vikram@sahyadrifleettech.in',
        address: 'Plot 18, Transport Nagar, Nigdi Pradhikaran',
        city: 'Pune',
        state: 'Maharashtra',
        gstNumber: '27AABCS4821L1Z5',
        canGenerateCertificate: true,
        commissionRate: '15.00',
        status: 'active',
      },
      {
        dealerCode: 'DTS-DLR-GJ02',
        companyName: 'Gujarat Highway Telematics',
        contactPerson: 'Harshad Patel',
        mobile: '+91 98980 71234',
        alternateMobile: '+91 98980 71235',
        email: 'harshad@gjtelematics.in',
        address: 'Shop 44, Golden Highway Complex, Narol',
        city: 'Ahmedabad',
        state: 'Gujarat',
        gstNumber: '24AADCG9104K1Z2',
        canGenerateCertificate: true,
        commissionRate: '12.50',
        status: 'active',
      },
    ])
    .returning();

  // 3. Customers
  const insertedCustomers = await db
    .insert(customers)
    .values([
      {
        dealerId: insertedDealers[0].id,
        customerName: 'Mahesh Kulkarni',
        companyName: 'Sahyadri Logistics Pvt Ltd',
        mobile: '+91 98231 60410',
        alternateNumber: '+91 98231 60411',
        email: 'fleet@sahyadrilogistics.in',
        address: 'Sector 24, MIDC Chakan, Taluka Khed',
        state: 'Maharashtra',
        city: 'Pune',
        gstNumber: '27AAACS9912E1Z8',
      },
      {
        dealerId: insertedDealers[1].id,
        customerName: 'Kiranbhai Shah',
        companyName: 'Navbharat Cargo Movers',
        mobile: '+91 98795 32018',
        alternateNumber: '+91 98795 32019',
        email: 'dispatch@navbharatcargo.in',
        address: 'Gate 3, Hazira Industrial Transport Yard',
        state: 'Gujarat',
        city: 'Surat',
        gstNumber: '24AABCN7741M1Z1',
      },
      {
        dealerId: insertedDealers[0].id,
        customerName: 'Harpreet Singh Gill',
        companyName: 'NorthStar Freight Carriers',
        mobile: '+91 98112 88450',
        alternateNumber: '+91 98112 88451',
        email: 'ops@northstarfreight.in',
        address: 'Plot 7, Sanjay Gandhi Transport Nagar',
        state: 'Delhi',
        city: 'New Delhi',
        gstNumber: '07AAECN3309D1Z4',
      },
      {
        dealerId: null,
        customerName: 'Anand Narayan',
        companyName: 'Kaveri Cold Chain Express',
        mobile: '+91 99001 44782',
        alternateNumber: '+91 99001 44783',
        email: 'logistics@kavericoldchain.in',
        address: 'Peenya Industrial Area Phase 2',
        state: 'Karnataka',
        city: 'Bengaluru',
        gstNumber: '29AAACK5582P1Z9',
      },
    ])
    .returning();

  // 4. GPS Providers
  const insertedProviders = await db
    .insert(gpsProviders)
    .values([
      {
        providerName: 'DriveTrack Demo Highway Simulator',
        protocolType: 'REST_API',
        baseUrl: 'https://telemetry.drivetracksolutions.in/api/v1/demo',
        apiKeyEncrypted: 'DEMO_MODE_KEY',
        webhookSecret: 'drivetrack-demo-secret',
        pollingIntervalSec: 15,
        isActive: true,
        isDemoMode: true,
        lastSyncAt: new Date(),
      },
      {
        providerName: 'AIS-140 National Telematics Gateway (Production Ready)',
        protocolType: 'AIS140_TCP',
        baseUrl: 'https://ais140-gateway.drivetracksolutions.in/ingest',
        apiKeyEncrypted: null,
        webhookSecret: null,
        pollingIntervalSec: 10,
        isActive: false,
        isDemoMode: false,
      },
    ])
    .returning();

  // 5. Vehicles
  const insertedVehicles = await db
    .insert(vehicles)
    .values([
      {
        customerId: insertedCustomers[0].id,
        dealerId: insertedDealers[0].id,
        registrationNumber: 'MH12TR4821',
        vehicleType: 'Heavy Commercial Truck',
        vehicleCategory: 'Goods Carrier (N3)',
        ownerName: 'Sahyadri Logistics Pvt Ltd',
        chassisNumber: 'MAT448091K2P48210',
        engineNumber: 'CUMMINS6BT884120',
        vehicleModel: 'Tata Prima 5530.S',
        state: 'Maharashtra',
        permitNumber: 'NP-MH-2026-48210',
        permitType: 'National Permit',
        permitValidity: isoOffsetDays(320),
        fitnessValidity: isoOffsetDays(290),
      },
      {
        customerId: insertedCustomers[0].id,
        dealerId: insertedDealers[0].id,
        registrationNumber: 'MH14GP9012',
        vehicleType: 'Container Carrier',
        vehicleCategory: 'Goods Carrier (N2)',
        ownerName: 'Sahyadri Logistics Pvt Ltd',
        chassisNumber: 'MB1NACHD5KP901234',
        engineNumber: 'HINOJ08E901288',
        vehicleModel: 'Ashok Leyland 2820',
        state: 'Maharashtra',
        permitNumber: 'SP-MH-2026-90123',
        permitType: 'State Permit',
        permitValidity: isoOffsetDays(24),
        fitnessValidity: isoOffsetDays(18),
      },
      {
        customerId: insertedCustomers[1].id,
        dealerId: insertedDealers[1].id,
        registrationNumber: 'GJ05BX7741',
        vehicleType: 'Tanker / Hazmat',
        vehicleCategory: 'Hazardous Goods Carrier',
        ownerName: 'Navbharat Cargo Movers',
        chassisNumber: 'MAT466102L3G77419',
        engineNumber: 'ISBe59L774102',
        vehicleModel: 'Tata Signa 4825.TK',
        state: 'Gujarat',
        permitNumber: 'NP-GJ-2026-77419',
        permitType: 'National Permit',
        permitValidity: isoOffsetDays(14),
        fitnessValidity: isoOffsetDays(45),
      },
      {
        customerId: insertedCustomers[2].id,
        dealerId: insertedDealers[0].id,
        registrationNumber: 'DL01GC3309',
        vehicleType: 'Intercity Bus',
        vehicleCategory: 'Passenger Transport (M3)',
        ownerName: 'NorthStar Freight Carriers',
        chassisNumber: 'MB8BUS4401M330988',
        engineNumber: 'VOLVOD8K330912',
        vehicleModel: 'BharatBenz 1624 Sleeper',
        state: 'Delhi',
        permitNumber: 'CC-DL-2026-33098',
        permitType: 'All India Tourist Permit',
        permitValidity: isoOffsetDays(6),
        fitnessValidity: isoOffsetDays(12),
      },
      {
        customerId: insertedCustomers[3].id,
        dealerId: null,
        registrationNumber: 'KA01AG5582',
        vehicleType: 'Refrigerated Van',
        vehicleCategory: 'Cold Chain Carrier',
        ownerName: 'Kaveri Cold Chain Express',
        chassisNumber: 'MEC2156CBKP558201',
        engineNumber: 'OM926LA558210',
        vehicleModel: 'BharatBenz 1923C Reefer',
        state: 'Karnataka',
        permitNumber: 'NP-KA-2026-55820',
        permitType: 'National Permit',
        permitValidity: isoOffsetDays(210),
        fitnessValidity: isoOffsetDays(180),
      },
      {
        customerId: insertedCustomers[3].id,
        dealerId: null,
        registrationNumber: 'WB23HT1190',
        vehicleType: 'Tipper Dumper',
        vehicleCategory: 'Mining & Infra Carrier',
        ownerName: 'Kaveri Cold Chain Express',
        chassisNumber: 'MAT412089J1W11904',
        engineNumber: 'CUMMINSB59119044',
        vehicleModel: 'Eicher Pro 6028T',
        state: 'West Bengal',
        permitNumber: 'SP-WB-2025-11904',
        permitType: 'State Permit',
        permitValidity: isoOffsetDays(-12),
        fitnessValidity: isoOffsetDays(-5),
      },
    ])
    .returning();

  // 6. GPS Devices
  const validDays = [245, 27, 13, 5, 190, -10];
  const deviceModels = [
    { mfg: 'Teltonika India', model: 'FMB920-AIS140', imei: '864290051104821', serial: 'DT-AIS-88401' },
    { mfg: 'Rosmerta Autotech', model: 'RTM-140 Pro', imei: '864290051109012', serial: 'DT-AIS-88402' },
    { mfg: 'Atlanta Systems', model: 'E-Track AIS140-Dual', imei: '864290051107741', serial: 'DT-AIS-88403' },
    { mfg: 'Accolade Electronics', model: 'VLTD-140 SOS', imei: '864290051103309', serial: 'DT-AIS-88404' },
    { mfg: 'Teltonika India', model: 'FMC130-AIS140', imei: '864290051105582', serial: 'DT-AIS-88405' },
    { mfg: 'Atlanta Systems', model: 'E-Track AIS140-Pro', imei: '864290051101190', serial: 'DT-AIS-88406' },
  ];

  const insertedDevices = await db
    .insert(gpsDevices)
    .values(
      insertedVehicles.map((v, idx) => ({
        imei: deviceModels[idx].imei,
        serialNumber: deviceModels[idx].serial,
        manufacturer: deviceModels[idx].mfg,
        model: deviceModels[idx].model,
        simNumber: `89910009876543210${idx + 1}`,
        simProvider: idx % 2 === 0 ? 'Airtel M2M eSIM' : 'Jio IoT Dual-Profile',
        installationDate: isoOffsetDays(validDays[idx] - 365),
        activationDate: isoOffsetDays(validDays[idx] - 365),
        validityDate: isoOffsetDays(validDays[idx]),
        status: validDays[idx] < 0 ? 'expired' : 'active',
        vehicleId: v.id,
        customerId: v.customerId,
        dealerId: v.dealerId,
        apiProviderId: insertedProviders[0].id,
        isDemo: true,
      }))
    )
    .returning();

  // 7. Certificates
  const rtoCodes = ['MH-12 Pune', 'MH-14 Pimpri-Chinchwad', 'GJ-05 Surat', 'DL-01 Central Delhi', 'KA-01 Bengaluru', 'WB-23 Barrackpore'];
  const insertedCerts = await db
    .insert(certificates)
    .values(
      insertedVehicles.map((v, idx) => {
        const dLeft = validDays[idx];
        const status = dLeft < 0 ? 'EXPIRED' : dLeft <= 30 ? 'EXPIRING SOON' : 'ACTIVE';
        return {
          certificateNumber: `DTS-CERT-2026-100${idx + 1}`,
          customerId: v.customerId,
          vehicleId: v.id,
          deviceId: insertedDevices[idx].id,
          dealerId: v.dealerId,
          installationDate: isoOffsetDays(dLeft - 365),
          validFromDate: isoOffsetDays(dLeft - 365),
          validTillDate: isoOffsetDays(dLeft),
          status,
          qrVerifyToken: `DTSQR2026${v.registrationNumber}`,
          selectedLogoSlots: [1, 2],
          authorizedSignatory: 'Akshay (Founder & Director)',
          rtoCode: rtoCodes[idx],
          remarks: 'AIS-140 VLTD & Dual SOS Panic Button tested and calibrated per MoRTH guidelines.',
        };
      })
    )
    .returning();

  // 8. Certificate Logos (Slots 1-4)
  await db.insert(certificateLogos).values([
    {
      slotNumber: 1,
      label: 'LOGO 1 — DriveTrack Official Brand Mark',
      fileName: 'drivetrack-official-logo.jpeg',
      mimeType: 'image/jpeg',
      imageDataUrl: OFFICIAL_LOGO_PATH,
      isEnabled: true,
      showOnWebsite: true,
      showOnCertificate: true,
      showOnDashboard: true,
      showOnInvoice: true,
      showOnReports: true,
    },
    {
      slotNumber: 2,
      label: 'LOGO 2 — AIS-140 ARAI/ICAT Compliance Seal',
      fileName: 'ais140-compliance-seal.svg',
      mimeType: 'image/svg+xml',
      imageDataUrl: PARTNER_CERT_SEAL_SVG,
      isEnabled: true,
      showOnWebsite: false,
      showOnCertificate: true,
      showOnDashboard: false,
      showOnInvoice: true,
      showOnReports: true,
    },
    {
      slotNumber: 3,
      label: 'LOGO 3 — Partner / Dealer Co-Brand Slot',
      fileName: 'slot-3-empty.svg',
      mimeType: 'image/svg+xml',
      imageDataUrl: PARTNER_CERT_SEAL_SVG,
      isEnabled: false,
      showOnWebsite: false,
      showOnCertificate: false,
      showOnDashboard: false,
      showOnInvoice: false,
      showOnReports: false,
    },
    {
      slotNumber: 4,
      label: 'LOGO 4 — State Transport Authority / Secondary Emblem',
      fileName: 'slot-4-empty.svg',
      mimeType: 'image/svg+xml',
      imageDataUrl: DEFAULT_SVG_LOGO,
      isEnabled: false,
      showOnWebsite: false,
      showOnCertificate: false,
      showOnDashboard: false,
      showOnInvoice: false,
      showOnReports: false,
    },
  ]);

  // 9. Initial GPS Tracking Data (with route history trail for each vehicle)
  const initialCoords = [
    [
      { lat: 18.5204, lng: 73.8567, speed: 58, loc: 'Pune Wakad Toll Plaza, NH-48' },
      { lat: 18.6412, lng: 73.6941, speed: 64, loc: 'Talegaon Expressway Stretch, MH' },
      { lat: 18.7546, lng: 73.4062, speed: 61, loc: 'Lonavala Khandala Ghat, NH-48' },
    ],
    [
      { lat: 19.9975, lng: 73.7898, speed: 48, loc: 'Nashik Ambad Industrial Area, MH' },
      { lat: 19.6836, lng: 73.473, speed: 52, loc: 'Kasara Highway Corridor, NH-160' },
      { lat: 19.2183, lng: 73.0867, speed: 0, loc: 'Bhiwandi Logistics Park (Idle), MH' },
    ],
    [
      { lat: 21.1702, lng: 72.8311, speed: 66, loc: 'Surat Hazira Terminal, GJ' },
      { lat: 21.7051, lng: 72.9959, speed: 71, loc: 'Bharuch Golden Bridge, NH-48' },
      { lat: 22.3072, lng: 73.1812, speed: 68, loc: 'Vadodara Express Bypass, GJ' },
    ],
    [
      { lat: 28.4595, lng: 77.0266, speed: 74, loc: 'Gurugram Toll Corridor, NH-48' },
      { lat: 28.1987, lng: 76.6191, speed: 84, loc: 'Bhiwadi Highway Section, RJ' },
      { lat: 27.6989, lng: 76.1856, speed: 78, loc: 'Behror Express Checkpost, RJ' },
    ],
    [
      { lat: 12.9716, lng: 77.5946, speed: 55, loc: 'Bengaluru Hosur Road, NH-48' },
      { lat: 12.7409, lng: 77.8253, speed: 62, loc: 'Hosur SIPCOT Freight Gate, TN' },
      { lat: 12.9165, lng: 79.1325, speed: 67, loc: 'Vellore Highway Corridor, TN' },
    ],
    [
      { lat: 22.5726, lng: 88.3639, speed: 44, loc: 'Kolkata Dankuni Yard, WB' },
      { lat: 23.2324, lng: 87.8615, speed: 0, loc: 'Bardhaman NH-19 Depot (Ignition OFF), WB' },
    ],
  ];

  const trackingRows: Array<typeof gpsTrackingData.$inferInsert> = [];
  insertedVehicles.forEach((v, idx) => {
    const trail = initialCoords[idx];
    trail.forEach((pt, pIdx) => {
      const recordedAt = new Date(Date.now() - (trail.length - 1 - pIdx) * 8 * 60 * 1000);
      trackingRows.push({
        deviceId: insertedDevices[idx].id,
        vehicleId: v.id,
        latitude: pt.lat,
        longitude: pt.lng,
        speed: pt.speed,
        heading: 45 + pIdx * 20,
        ignitionOn: pt.speed > 0,
        batteryVoltage: pt.speed > 0 ? 24.4 : 23.6,
        satelliteCount: 11,
        locationName: pt.loc,
        isDemo: true,
        recordedAt,
      });
    });
  });
  await db.insert(gpsTrackingData).values(trackingRows);

  // 10. Geofences
  await db.insert(geofences).values([
    {
      vehicleId: insertedVehicles[0].id,
      customerId: insertedCustomers[0].id,
      name: 'Pune-Mumbai Expressway Safe Corridor',
      centerLat: 18.7546,
      centerLng: 73.4062,
      radiusMeters: 45000,
      isActive: true,
    },
    {
      vehicleId: insertedVehicles[2].id,
      customerId: insertedCustomers[1].id,
      name: 'Gujarat Chemical Freight Zone',
      centerLat: 22.3072,
      centerLng: 73.1812,
      radiusMeters: 60000,
      isActive: true,
    },
  ]);

  // 11. Payments & Subscriptions
  await db.insert(payments).values(
    insertedVehicles.map((v, idx) => ({
      customerId: v.customerId,
      dealerId: v.dealerId,
      vehicleId: v.id,
      invoiceNumber: `INV-DTS-2026-${4100 + idx}`,
      amount: idx % 2 === 0 ? '6500.00' : '4200.00',
      gstAmount: idx % 2 === 0 ? '1170.00' : '756.00',
      totalAmount: idx % 2 === 0 ? '7670.00' : '4956.00',
      paymentMode: idx % 2 === 0 ? 'UPI' : 'NEFT',
      transactionRef: `UTR26DTS900${idx + 1}`,
      paymentStatus: 'paid',
      purpose: idx % 2 === 0 ? 'fitment' : 'renewal',
      paidAt: new Date(Date.now() - idx * 5 * 86400000),
    }))
  );

  await db.insert(subscriptions).values(
    insertedVehicles.map((v, idx) => ({
      vehicleId: v.id,
      customerId: v.customerId,
      deviceId: insertedDevices[idx].id,
      planName: 'AIS-140 Dual-SIM + Panic Monitoring Annual',
      billingCycle: 'annual',
      amount: '4200.00',
      startDate: isoOffsetDays(validDays[idx] - 365),
      endDate: isoOffsetDays(validDays[idx]),
      status: validDays[idx] < 0 ? 'expired' : validDays[idx] <= 30 ? 'expiring_soon' : 'active',
      autoRenew: true,
    }))
  );

  // 12. Initial Expiry & Operational Alerts
  await db.insert(alerts).values([
    {
      vehicleId: insertedVehicles[3].id,
      deviceId: insertedDevices[3].id,
      customerId: insertedCustomers[2].id,
      certificateId: insertedCerts[3].id,
      alertType: 'OVERSPEED',
      severity: 'warning',
      message: 'Overspeed Alert: DL01GC3309 recorded 84 km/h near Bhiwadi Highway Section [DEMO].',
      latitude: 28.1987,
      longitude: 76.6191,
    },
    {
      vehicleId: insertedVehicles[1].id,
      deviceId: insertedDevices[1].id,
      customerId: insertedCustomers[0].id,
      certificateId: insertedCerts[1].id,
      alertType: 'EXPIRY_30_DAYS',
      severity: 'info',
      message: `30-Day Notice: Certificate ${insertedCerts[1].certificateNumber} expires on ${insertedCerts[1].validTillDate}.`,
    },
    {
      vehicleId: insertedVehicles[2].id,
      deviceId: insertedDevices[2].id,
      customerId: insertedCustomers[1].id,
      certificateId: insertedCerts[2].id,
      alertType: 'EXPIRY_15_DAYS',
      severity: 'warning',
      message: `Reminder: Certificate ${insertedCerts[2].certificateNumber} expires in 13 days (${insertedCerts[2].validTillDate}).`,
    },
    {
      vehicleId: insertedVehicles[3].id,
      deviceId: insertedDevices[3].id,
      customerId: insertedCustomers[2].id,
      certificateId: insertedCerts[3].id,
      alertType: 'EXPIRY_7_DAYS',
      severity: 'critical',
      message: `Urgent: Certificate ${insertedCerts[3].certificateNumber} expires in 5 days (${insertedCerts[3].validTillDate}).`,
    },
    {
      vehicleId: insertedVehicles[5].id,
      deviceId: insertedDevices[5].id,
      customerId: insertedCustomers[3].id,
      certificateId: insertedCerts[5].id,
      alertType: 'EXPIRED',
      severity: 'critical',
      message: `Fitment Certificate ${insertedCerts[5].certificateNumber} has EXPIRED (${insertedCerts[5].validTillDate}).`,
    },
  ]);

  await ensureExtendedReportSeedData();
}

async function ensureExtendedReportSeedData(): Promise<void> {
  const [{ value: coinCount }] = await db.select({ value: count() }).from(trackingCoins);
  if (Number(coinCount) > 0) return;

  const [allDealers, allCust, allVeh, allDev, allSubs] = await Promise.all([
    db.select().from(dealers),
    db.select().from(customers),
    db.select().from(vehicles),
    db.select().from(gpsDevices),
    db.select().from(subscriptions),
  ]);

  if (allVeh.length === 0 || allDev.length === 0) return;

  const coinEntries = [
    ...allVeh.map((v, idx) => {
      const dev = allDev[idx % allDev.length];
      const isExpiring = idx === 1 || idx === 2;
      const isDetached = idx === 4;
      return {
        coinCode: `DTS-COIN-2026-10${idx + 1}`,
        coinType: idx % 2 === 0 ? 'AIS140_ANNUAL' : 'FLEET_PRO_ANNUAL',
        dealerId: v.dealerId ?? allDealers[0]?.id ?? null,
        customerId: v.customerId,
        vehicleId: isDetached ? null : v.id,
        deviceId: isDetached ? null : dev.id,
        status: isDetached ? 'detached' : isExpiring ? 'attached' : 'attached',
        attachedAt: isoOffsetDays(-180 + idx * 12),
        detachedAt: isDetached ? isoOffsetDays(-3) : null,
        expiryDate: isExpiring ? isoOffsetDays(14 + idx * 5) : isoOffsetDays(195 + idx * 20),
        detachedReason: isDetached ? 'Vehicle sold & transferred to new chassis' : null,
        remarks: isDetached ? 'Detached for reallocation to dealer pool' : 'Active AIS-140 compliance coin',
      };
    }),
    {
      coinCode: 'DTS-COIN-2026-201',
      coinType: 'AIS140_ANNUAL',
      dealerId: allDealers[0]?.id ?? null,
      customerId: null,
      vehicleId: null,
      deviceId: null,
      status: 'distributed',
      attachedAt: null,
      detachedAt: null,
      expiryDate: isoOffsetDays(365),
      detachedReason: null,
      remarks: 'Distributed to Gurgaon/NCR dealer inventory',
    },
    {
      coinCode: 'DTS-COIN-2026-202',
      coinType: 'SIM_RENEWAL',
      dealerId: allDealers[1]?.id ?? allDealers[0]?.id ?? null,
      customerId: allCust[0]?.id ?? null,
      vehicleId: null,
      deviceId: null,
      status: 'distributed',
      attachedAt: null,
      detachedAt: null,
      expiryDate: isoOffsetDays(12),
      detachedReason: null,
      remarks: 'Unattached renewal coin nearing expiry',
    },
  ];
  await db.insert(trackingCoins).values(coinEntries);

  await db.insert(deviceCommands).values(
    allVeh.slice(0, 5).map((v, idx) => {
      const dev = allDev[idx % allDev.length];
      const cmds = [
        { type: 'CHECK_LOCATION', payload: 'LOC?#', resp: 'LAT:28.4421,LNG:77.0156,SPD:48' },
        { type: 'SET_OVERSPEED_LIMIT', payload: 'SPEED,80#', resp: 'OK:SPEED LIMIT 80 KM/H' },
        { type: 'SOS_TEST', payload: 'PANIC,TEST#', resp: 'ACK:SOS INPUT ACTIVE' },
        { type: 'IMMOBILIZE', payload: 'RELAY,1#', resp: 'RELAY CUTOFF ARMED (SAFE <20 KM/H)' },
        { type: 'RESUME_ENGINE', payload: 'RELAY,0#', resp: 'RELAY RESTORED OK' },
      ];
      const chosen = cmds[idx % cmds.length];
      return {
        vehicleId: v.id,
        deviceId: dev.id,
        customerId: v.customerId,
        dealerId: v.dealerId,
        commandType: chosen.type,
        commandPayload: chosen.payload,
        channel: idx % 2 === 0 ? 'GPRS' : 'SMS',
        deliveryStatus: 'acknowledged',
        responseText: chosen.resp,
        sentByEmail: 'akshay@drivetracksolutions.in',
        sentAt: new Date(Date.now() - idx * 3600000 * 6),
      };
    })
  );

  await db.insert(subscriptionEvents).values(
    allSubs.map((s, idx) => {
      const veh = allVeh.find((v) => v.id === s.vehicleId);
      const isExpired = s.status === 'expired' || idx === allSubs.length - 1;
      return {
        subscriptionId: s.id,
        customerId: s.customerId,
        vehicleId: s.vehicleId,
        dealerId: veh?.dealerId ?? null,
        previousPlan: idx % 2 === 0 ? 'Basic GPS 6-Month' : 'AIS-140 Standard Annual',
        newPlan: isExpired ? 'Expired — Renewal Pending' : s.planName,
        eventType: isExpired ? 'EXPIRED' : idx % 2 === 0 ? 'CHANGED' : 'RENEWED',
        oldEndDate: isoOffsetDays(isExpired ? -4 : -15),
        newEndDate: s.endDate,
        changedByEmail: 'akshay@drivetracksolutions.in',
        remarks: isExpired ? 'Subscription validity elapsed; renewal alert dispatched' : 'Upgraded to Dual-SIM AIS-140 plan',
      };
    })
  );

  await db.insert(googleMapApiLogs).values([
    {
      apiService: 'Maps JavaScript API',
      endpointTag: 'live-fleet-map-render',
      vehicleId: allVeh[0]?.id ?? null,
      customerId: allVeh[0]?.customerId ?? null,
      requestCount: 142,
      statusCode: 200,
      latencyMs: 74,
      recordedDate: isoOffsetDays(0),
    },
    {
      apiService: 'AdvancedMarkerElement',
      endpointTag: 'vehicle-pin-refresh',
      vehicleId: allVeh[1]?.id ?? null,
      customerId: allVeh[1]?.customerId ?? null,
      requestCount: 318,
      statusCode: 200,
      latencyMs: 42,
      recordedDate: isoOffsetDays(0),
    },
    {
      apiService: 'Route Polyline',
      endpointTag: 'history-playback-path',
      vehicleId: allVeh[2]?.id ?? null,
      customerId: allVeh[2]?.customerId ?? null,
      requestCount: 64,
      statusCode: 200,
      latencyMs: 91,
      recordedDate: isoOffsetDays(-1),
    },
    {
      apiService: 'Geofence Overlay',
      endpointTag: 'corridor-radius-check',
      vehicleId: allVeh[0]?.id ?? null,
      customerId: allVeh[0]?.customerId ?? null,
      requestCount: 89,
      statusCode: 200,
      latencyMs: 53,
      recordedDate: isoOffsetDays(-1),
    },
  ]);
}

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  alerts,
  auditLogs,
  certificateLogos,
  certificates,
  contactInquiries,
  customers,
  dealers,
  deviceCommands,
  documents,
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
  users,
  vehicles,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  AuthRequest,
  requireAuth,
  requireRoles,
  resolveUserTransportId,
  signSessionToken,
  UserRoleName,
} from './src/middleware/auth.ts';
import { recordAuditLog } from './src/server/audit.ts';
import { computeCertificateStatus, syncExpiryAndGenerateAlerts } from './src/server/expiryService.ts';
import {
  processTelemetryPacket,
  simulateDemoFleetTick,
  StandardRestGpsAdapter,
  validateExternalProviderUrl,
} from './src/server/gpsAdapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Lazy seed on first /api call (excluding /api/health)
app.use('/api', async (req, _res, next) => {
  if (req.path !== '/health') {
    await ensureSeedData();
  }
  next();
});

function isSafeDataOrHttpUrl(val: string): boolean {
  if (!val) return false;
  if (val.startsWith('/assets/')) return true;
  if (val.startsWith('data:image/') || val.startsWith('data:application/pdf')) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    mobile: u.mobile,
    roleName: u.roleName as UserRoleName,
    dealerId: u.dealerId,
    customerId: u.customerId,
    isActive: u.isActive,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

// ============================================================================
// HEALTH & PUBLIC ENDPOINTS
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'DriveTrack Solutions API' });
});

app.get('/api/public/overview', async (_req, res) => {
  try {
    const [allLogos, allVehicles, allDevices, allTracking, allCerts] = await Promise.all([
      db.select().from(certificateLogos).orderBy(certificateLogos.slotNumber),
      db.select().from(vehicles),
      db.select().from(gpsDevices),
      db.select().from(gpsTrackingData).orderBy(desc(gpsTrackingData.recordedAt)).limit(60),
      db.select().from(certificates),
    ]);

    const latestByVehicle: Record<number, typeof gpsTrackingData.$inferSelect> = {};
    for (const pt of allTracking) {
      if (!latestByVehicle[pt.vehicleId]) {
        latestByVehicle[pt.vehicleId] = pt;
      }
    }

    const demoFleet = allVehicles.slice(0, 6).map((v) => {
      const dev = allDevices.find((d) => d.vehicleId === v.id);
      const pos = latestByVehicle[v.id];
      return {
        vehicleId: v.id,
        registrationNumber: v.registrationNumber,
        vehicleType: v.vehicleType,
        vehicleModel: v.vehicleModel,
        state: v.state,
        imei: dev?.imei ?? 'N/A',
        latitude: pos?.latitude ?? 18.7546,
        longitude: pos?.longitude ?? 73.4062,
        speed: pos?.speed ?? 0,
        heading: pos?.heading ?? 0,
        ignitionOn: pos?.ignitionOn ?? false,
        locationName: pos?.locationName ?? 'Highway Corridor',
        recordedAt: pos?.recordedAt ?? new Date(),
        isDemo: pos?.isDemo ?? true,
      };
    });

    res.json({
      websiteLogos: allLogos.filter((l) => l.isEnabled && l.showOnWebsite),
      demoFleet,
      stats: {
        activeVehicles: allVehicles.length,
        activeDevices: allDevices.filter((d) => d.status === 'active').length,
        certificatesIssued: allCerts.length,
      },
    });
  } catch (err) {
    console.error('Public overview error:', err);
    res.status(500).json({ error: 'Unable to load public overview.' });
  }
});

app.get('/api/public/verify-certificate/:query', async (req, res) => {
  try {
    const q = String(req.params.query || '').trim();
    if (!q) return res.status(400).json({ error: 'Certificate number or QR token required.' });

    const matches = await db
      .select()
      .from(certificates)
      .where(or(eq(certificates.certificateNumber, q), eq(certificates.qrVerifyToken, q)))
      .limit(1);

    if (matches.length === 0) {
      return res.status(404).json({ verified: false, error: 'Certificate not found in DriveTrack registry.' });
    }

    const cert = matches[0];
    const { status, daysLeft } = computeCertificateStatus(cert.validTillDate);

    const [custRows, vehRows, devRows, logos] = await Promise.all([
      db.select().from(customers).where(eq(customers.id, cert.customerId)).limit(1),
      db.select().from(vehicles).where(eq(vehicles.id, cert.vehicleId)).limit(1),
      db.select().from(gpsDevices).where(eq(gpsDevices.id, cert.deviceId)).limit(1),
      db.select().from(certificateLogos).orderBy(certificateLogos.slotNumber),
    ]);

    const activeLogos = logos.filter(
      (l) => l.isEnabled && l.showOnCertificate && cert.selectedLogoSlots.includes(l.slotNumber)
    );

    res.json({
      verified: true,
      certificate: {
        ...cert,
        status,
        daysLeft,
      },
      customer: custRows[0]
        ? {
            customerName: custRows[0].customerName,
            companyName: custRows[0].companyName,
            city: custRows[0].city,
            state: custRows[0].state,
          }
        : null,
      vehicle: vehRows[0]
        ? {
            registrationNumber: vehRows[0].registrationNumber,
            vehicleType: vehRows[0].vehicleType,
            vehicleModel: vehRows[0].vehicleModel,
            chassisNumber: vehRows[0].chassisNumber,
            engineNumber: vehRows[0].engineNumber,
            state: vehRows[0].state,
          }
        : null,
      device: devRows[0]
        ? {
            imei: devRows[0].imei,
            manufacturer: devRows[0].manufacturer,
            model: devRows[0].model,
          }
        : null,
      logos: activeLogos,
    });
  } catch (err) {
    console.error('Certificate verification error:', err);
    res.status(500).json({ error: 'Verification failed.' });
  }
});

app.post('/api/public/contact', async (req, res) => {
  try {
    const { name, companyName, mobile, email, serviceInterest, city, message } = req.body;
    if (!name || !mobile || !serviceInterest || !message) {
      return res.status(400).json({ error: 'Name, mobile number, service interest, and message are required.' });
    }
    const [created] = await db
      .insert(contactInquiries)
      .values({
        name: String(name).trim(),
        companyName: companyName ? String(companyName).trim() : null,
        mobile: String(mobile).trim(),
        email: email ? String(email).trim() : null,
        serviceInterest: String(serviceInterest).trim(),
        city: city ? String(city).trim() : null,
        message: String(message).trim(),
      })
      .returning();

    res.status(201).json({ success: true, inquiryId: created.id });
  } catch (err) {
    console.error('Contact form error:', err);
    res.status(500).json({ error: 'Could not submit inquiry.' });
  }
});

// Public dealer & customer self-registration is disabled; Admin/Dealers onboard accounts inside the portal.

// ============================================================================
// AUTHENTICATION ENDPOINTS (First-Run Super Admin Claim, Email/Pass, Google SSO)
// ============================================================================

app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    const superAdmins = await db
      .select()
      .from(users)
      .where(eq(users.roleName, 'super_admin'));

    const hasClaimedPasswordAdmin = superAdmins.some((u) => Boolean(u.passwordHash));
    const hasEnvPasscode = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE);

    res.json({
      requiresBootstrap: !hasClaimedPasswordAdmin && !hasEnvPasscode,
      hasSuperAdmin: superAdmins.length > 0,
    });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Unable to check bootstrap status.' });
  }
});

app.post('/api/auth/bootstrap-admin', async (req, res) => {
  try {
    const { fullName, email, password } = req.body;
    if (!fullName || !email || !password || String(password).length < 8) {
      return res.status(400).json({ error: 'Full name, email, and a password (min 8 chars) are required.' });
    }

    const existingAdmins = await db
      .select()
      .from(users)
      .where(eq(users.roleName, 'super_admin'));
    if (existingAdmins.some((u) => Boolean(u.passwordHash))) {
      return res.status(403).json({ error: 'Super Admin account is already claimed. Please sign in.' });
    }

    const normEmail = String(email).trim().toLowerCase();
    const superRole = await db.select().from(roles).where(eq(roles.name, 'super_admin')).limit(1);
    const passwordHash = await bcrypt.hash(String(password), 12);

    const [claimed] = await db
      .insert(users)
      .values({
        email: normEmail,
        passwordHash,
        fullName: String(fullName).trim(),
        roleId: superRole[0]?.id ?? null,
        roleName: 'super_admin',
        isActive: true,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          passwordHash,
          fullName: String(fullName).trim(),
          roleId: superRole[0]?.id ?? null,
          roleName: 'super_admin',
          updatedAt: new Date(),
          lastLoginAt: new Date(),
        },
      })
      .returning();

    const authCtx = {
      id: claimed.id,
      uid: claimed.uid,
      email: claimed.email,
      fullName: claimed.fullName,
      roleName: 'super_admin' as UserRoleName,
      dealerId: null,
      customerId: null,
    };

    const token = signSessionToken(authCtx);
    await recordAuditLog(authCtx, 'BOOTSTRAP_SUPER_ADMIN', 'user', claimed.id, 'Super Admin credentials claimed');

    res.status(201).json({ token, user: authCtx });
  } catch (err) {
    console.error('Bootstrap admin error:', err);
    res.status(500).json({ error: 'Failed to claim Super Admin account.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, username, transportId, password, portalType } = req.body;
    const rawIdentifier =
      typeof transportId === 'string' && transportId.trim()
        ? transportId
        : typeof email === 'string' && email.trim()
        ? email
        : typeof username === 'string'
        ? username
        : '';
    if (!rawIdentifier.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Transport ID / Email and password are required.' });
    }
    const normIdentifier = rawIdentifier.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(or(eq(users.email, normIdentifier), sql`LOWER(${users.username}) = ${normIdentifier}`))
      .limit(1);

    const enforcePortalRole = (roleName: string, dealerId: number | null, customerId: number | null): string | null => {
      if (portalType === 'admin' && roleName !== 'super_admin' && roleName !== 'admin') {
        return 'Admin & Super Admin portal can only be opened by Admin accounts.';
      }
      if (portalType === 'dealer' && (roleName !== 'dealer' || !dealerId)) {
        return 'Dealer portal can only be opened by an authorized Dealer account.';
      }
      if (portalType === 'customer' && (roleName !== 'customer' || !customerId)) {
        return 'Customer Sign In is restricted to Fleet Customer Transport ID accounts.';
      }
      return null;
    };

    // Optional ADMIN_BOOTSTRAP_PASSCODE override if configured in environment secrets
    if (
      process.env.ADMIN_BOOTSTRAP_PASSCODE &&
      password === process.env.ADMIN_BOOTSTRAP_PASSCODE &&
      rows.length > 0 &&
      rows[0].roleName === 'super_admin'
    ) {
      const u = rows[0];
      const portalErr = enforcePortalRole(u.roleName, u.dealerId, u.customerId);
      if (portalErr) {
        return res.status(403).json({ error: portalErr });
      }
      const resolvedTransportId = await resolveUserTransportId(u.username, u.customerId, u.roleName);
      const ctx = {
        id: u.id,
        uid: u.uid,
        username: u.username ?? null,
        transportId: resolvedTransportId,
        email: u.email,
        fullName: u.fullName,
        roleName: u.roleName as UserRoleName,
        dealerId: u.dealerId,
        customerId: u.customerId,
      };
      return res.json({ token: signSessionToken(ctx), user: ctx });
    }

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const u = rows[0];
    if (!u.passwordHash) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (!u.isActive) {
      return res.status(403).json({ error: 'Account is suspended. Contact DriveTrack Admin.' });
    }

    const match = await bcrypt.compare(String(password), u.passwordHash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const portalErr = enforcePortalRole(u.roleName, u.dealerId, u.customerId);
    if (portalErr) {
      return res.status(403).json({ error: portalErr });
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, u.id));

    const resolvedTransportId = await resolveUserTransportId(u.username, u.customerId, u.roleName);
    const ctx = {
      id: u.id,
      uid: u.uid,
      username: u.username ?? null,
      transportId: resolvedTransportId,
      email: u.email,
      fullName: u.fullName,
      roleName: u.roleName as UserRoleName,
      dealerId: u.dealerId,
      customerId: u.customerId,
    };

    await recordAuditLog(ctx, 'LOGIN', 'user', u.id, 'Password authentication succeeded');
    res.json({ token: signSessionToken(ctx), user: ctx });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Authentication failed.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const portalType = req.body?.portalType;
  if (portalType === 'admin' && user.roleName !== 'super_admin' && user.roleName !== 'admin') {
    return res.status(403).json({ error: 'Admin & Super Admin portal can only be opened by Admin accounts.' });
  }
  if (portalType === 'dealer' && (user.roleName !== 'dealer' || !user.dealerId)) {
    return res.status(403).json({ error: 'Dealer portal can only be opened by an authorized Dealer account.' });
  }
  if (portalType === 'customer' && (user.roleName !== 'customer' || !user.customerId)) {
    return res.status(403).json({ error: 'Customer portal is restricted to Customer accounts.' });
  }
  res.json({ user });
});

// ============================================================================
// PROTECTED DASHBOARD OVERVIEW
// ============================================================================

app.get(
  '/api/dashboard/stats',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
  try {
    await syncExpiryAndGenerateAlerts();
    const user = req.authUser!;

    const [allCust, allVeh, allDev, allDealers, allCerts, allAlerts, allPayments, allLogos] =
      await Promise.all([
        db.select().from(customers),
        db.select().from(vehicles),
        db.select().from(gpsDevices),
        db.select().from(dealers),
        db.select().from(certificates),
        db.select().from(alerts).orderBy(desc(alerts.createdAt)),
        db.select().from(payments).orderBy(desc(payments.paidAt)),
        db.select().from(certificateLogos).orderBy(certificateLogos.slotNumber),
      ]);

    const scopedCust =
      user.roleName === 'dealer'
        ? allCust.filter((c) => Boolean(user.dealerId) && c.dealerId === user.dealerId)
        : user.roleName === 'customer'
        ? allCust.filter((c) => Boolean(user.customerId) && c.id === user.customerId)
        : allCust;

    const scopedVeh =
      user.roleName === 'dealer'
        ? allVeh.filter((v) => Boolean(user.dealerId) && v.dealerId === user.dealerId)
        : user.roleName === 'customer'
        ? allVeh.filter((v) => Boolean(user.customerId) && v.customerId === user.customerId)
        : allVeh;

    const scopedDev =
      user.roleName === 'dealer'
        ? allDev.filter((d) => Boolean(user.dealerId) && d.dealerId === user.dealerId)
        : user.roleName === 'customer'
        ? allDev.filter((d) => Boolean(user.customerId) && d.customerId === user.customerId)
        : allDev;

    const scopedCerts =
      user.roleName === 'dealer'
        ? allCerts.filter((c) => Boolean(user.dealerId) && c.dealerId === user.dealerId)
        : user.roleName === 'customer'
        ? allCerts.filter((c) => Boolean(user.customerId) && c.customerId === user.customerId)
        : allCerts;

    const scopedAlerts =
      user.roleName === 'customer'
        ? allAlerts.filter((a) => Boolean(user.customerId) && a.customerId === user.customerId)
        : user.roleName === 'dealer'
        ? allAlerts.filter((a) => a.vehicleId && scopedVeh.some((v) => v.id === a.vehicleId))
        : allAlerts;

    const scopedPayments =
      user.roleName === 'dealer'
        ? allPayments.filter((p) => Boolean(user.dealerId) && p.dealerId === user.dealerId)
        : user.roleName === 'customer'
        ? allPayments.filter((p) => Boolean(user.customerId) && p.customerId === user.customerId)
        : allPayments;

    const totalRevenue = scopedPayments
      .filter((p) => p.paymentStatus === 'paid')
      .reduce((acc, p) => acc + Number(p.totalAmount), 0);

    const activeCertificates = scopedCerts.filter((c) => c.status === 'ACTIVE').length;
    const expiringCertificates = scopedCerts.filter((c) => c.status === 'EXPIRING SOON').length;
    const expiredCertificates = scopedCerts.filter((c) => c.status === 'EXPIRED').length;

    res.json({
      kpis: {
        totalCustomers: scopedCust.length,
        totalVehicles: scopedVeh.length,
        totalDevices: scopedDev.length,
        activeDevices: scopedDev.filter((d) => d.status === 'active').length,
        expiredDevices: scopedDev.filter((d) => d.status === 'expired').length,
        totalDealers: user.roleName === 'super_admin' || user.roleName === 'admin' ? allDealers.length : 1,
        certificatesGenerated: scopedCerts.length,
        activeCertificates,
        expiringCertificates,
        expiredCertificates,
        upcomingExpiry: expiringCertificates,
        totalRevenue,
        unreadAlerts: scopedAlerts.filter((a) => !a.isRead).length,
      },
      recentAlerts: scopedAlerts.slice(0, 8),
      recentPayments: scopedPayments.slice(0, 6),
      dashboardLogos: allLogos.filter((l) => l.isEnabled && l.showOnDashboard),
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    res.status(500).json({ error: 'Unable to load dashboard stats.' });
  }
});

// ============================================================================
// CUSTOMERS & CUSTOMER DOCUMENTS
// ============================================================================

app.get('/api/customers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let rows = await db.select().from(customers).orderBy(desc(customers.createdAt));
    if (user.roleName === 'dealer') {
      rows = rows.filter((c) => Boolean(user.dealerId) && c.dealerId === user.dealerId);
    } else if (user.roleName === 'customer') {
      rows = rows.filter((c) => Boolean(user.customerId) && c.id === user.customerId);
    }
    res.json(rows);
  } catch (err) {
    console.error('Fetch customers error:', err);
    res.status(500).json({ error: 'Unable to load customers.' });
  }
});

app.post(
  '/api/customers',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const {
        username,
        customerName,
        name,
        companyName,
        mobile,
        phone,
        alternateNumber,
        email,
        address,
        state,
        city,
        gstNumber,
        dealerId,
        loginPassword,
        password,
        confirmPassword,
        timezone,
        inactiveTimeHours,
        language,
        subscriptionStartDate,
        subscriptionDueDate,
        subscriptionExtendDate,
        subscriptionExpiryCount,
        maxPoiRadiusKm,
        minAddressDistanceKm,
        dataRestrictionDays,
      } = req.body;

      const resolvedCompany = String(companyName || '').trim();
      const resolvedUsername = username ? String(username).trim().toLowerCase() : null;
      const resolvedCustomerName = String(customerName || name || resolvedCompany || '').trim();
      const resolvedMobile = String(mobile || phone || 'N/A').trim();
      const resolvedEmail = email
        ? String(email).trim().toLowerCase()
        : resolvedUsername
        ? `${resolvedUsername.replace(/[^a-z0-9_.\-]/g, '_')}@transporter.drivetrack.in`
        : '';
      const resolvedAddress = String(address || 'India').trim();
      const resolvedCity = String(city || 'Gurgaon').trim();
      const resolvedState = String(state || 'Haryana').trim();
      const rawPassword = typeof password === 'string' && password ? password : typeof loginPassword === 'string' ? loginPassword : '';

      if (!resolvedCompany || !resolvedCustomerName || !resolvedEmail) {
        return res.status(400).json({ error: 'Company Name and Username/Email are required.' });
      }

      if (resolvedUsername && !/^[A-Za-z0-9_\-*@]+$/.test(resolvedUsername)) {
        return res.status(400).json({ error: 'Username may only contain letters, numbers, _, -, *, @.' });
      }

      if (rawPassword) {
        if (rawPassword.length < 8) {
          return res.status(400).json({ error: 'Password must be at least 8 characters.' });
        }
        if (typeof confirmPassword === 'string' && confirmPassword !== rawPassword) {
          return res.status(400).json({ error: 'Password and Confirm Password do not match.' });
        }
      }

      if (resolvedUsername) {
        const dupUser = await db
          .select({ id: users.id })
          .from(users)
          .where(or(eq(users.username, resolvedUsername), eq(users.email, resolvedEmail)))
          .limit(1);
        if (dupUser.length > 0) {
          return res.status(409).json({ error: 'Username or email is already registered.' });
        }
      }

      const assignedDealerId = user.roleName === 'dealer' ? user.dealerId : dealerId ? Number(dealerId) : null;

      const [created] = await db
        .insert(customers)
        .values({
          dealerId: assignedDealerId,
          username: resolvedUsername,
          customerName: resolvedCustomerName,
          companyName: resolvedCompany,
          mobile: resolvedMobile,
          alternateNumber: alternateNumber ? String(alternateNumber).trim() : null,
          email: resolvedEmail,
          address: resolvedAddress,
          state: resolvedState,
          city: resolvedCity,
          gstNumber: gstNumber ? String(gstNumber).trim().toUpperCase() : null,
          timezone: timezone ? String(timezone).trim() : '(GMT+5:30) Asia/Calcutta',
          inactiveTimeHours: inactiveTimeHours ? Number(inactiveTimeHours) : 12,
          language: language ? String(language).trim() : 'English',
          subscriptionStartDate: subscriptionStartDate ? String(subscriptionStartDate) : null,
          subscriptionDueDate: subscriptionDueDate ? String(subscriptionDueDate) : null,
          subscriptionExtendDate: subscriptionExtendDate ? String(subscriptionExtendDate) : null,
          subscriptionExpiryCount:
            subscriptionExpiryCount !== undefined && subscriptionExpiryCount !== ''
              ? Number(subscriptionExpiryCount)
              : 10,
          maxPoiRadiusKm:
            maxPoiRadiusKm !== undefined && maxPoiRadiusKm !== '' ? Number(maxPoiRadiusKm) : null,
          minAddressDistanceKm:
            minAddressDistanceKm !== undefined && minAddressDistanceKm !== ''
              ? Number(minAddressDistanceKm)
              : null,
          dataRestrictionDays:
            dataRestrictionDays !== undefined && dataRestrictionDays !== ''
              ? Number(dataRestrictionDays)
              : null,
        })
        .returning();

      // Provision transporter/customer portal login when password is provided
      if (rawPassword && rawPassword.length >= 8) {
        const custRole = await db.select().from(roles).where(eq(roles.name, 'customer')).limit(1);
        const hash = await bcrypt.hash(rawPassword, 12);
        await db
          .insert(users)
          .values({
            username: resolvedUsername,
            email: created.email,
            passwordHash: hash,
            fullName: created.customerName,
            mobile: created.mobile,
            roleId: custRole[0]?.id ?? null,
            roleName: 'customer',
            customerId: created.id,
            isActive: true,
          })
          .onConflictDoNothing();
      }

      await recordAuditLog(
        user,
        'CREATE_CUSTOMER',
        'customer',
        created.id,
        `Added transporter/customer ${created.companyName}`
      );
      res.status(201).json(created);
    } catch (err) {
      console.error('Create customer error:', err);
      res.status(500).json({ error: 'Failed to create transporter/customer.' });
    }
  }
);

app.put(
  '/api/customers/:id',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const user = req.authUser!;
      const existing = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Customer not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || existing[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Dealers can only edit their own customers.' });
      }

      const { customerName, companyName, mobile, alternateNumber, email, address, state, city, gstNumber } = req.body;
      const [updated] = await db
        .update(customers)
        .set({
          customerName: customerName ?? existing[0].customerName,
          companyName: companyName ?? existing[0].companyName,
          mobile: mobile ?? existing[0].mobile,
          alternateNumber: alternateNumber !== undefined ? alternateNumber : existing[0].alternateNumber,
          email: email ? String(email).trim().toLowerCase() : existing[0].email,
          address: address ?? existing[0].address,
          state: state ?? existing[0].state,
          city: city ?? existing[0].city,
          gstNumber: gstNumber !== undefined ? gstNumber : existing[0].gstNumber,
        })
        .where(eq(customers.id, id))
        .returning();

      await recordAuditLog(user, 'UPDATE_CUSTOMER', 'customer', id, `Updated customer ${updated.companyName}`);
      res.json(updated);
    } catch (err) {
      console.error('Update customer error:', err);
      res.status(500).json({ error: 'Failed to update customer.' });
    }
  }
);

app.delete(
  '/api/customers/:id',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(customers).where(eq(customers.id, id));
      await recordAuditLog(req.authUser!, 'DELETE_CUSTOMER', 'customer', id, `Deleted customer #${id}`);
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete customer error:', err);
      res.status(500).json({ error: 'Failed to delete customer.' });
    }
  }
);

app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const customerIdParam = req.query.customerId ? Number(req.query.customerId) : null;
    let rows = await db.select().from(documents).orderBy(desc(documents.createdAt));

    if (user.roleName === 'customer') {
      rows = rows.filter((d) => Boolean(user.customerId) && d.customerId === user.customerId);
    } else if (user.roleName === 'dealer') {
      const myCust = user.dealerId ? await db.select().from(customers).where(eq(customers.dealerId, user.dealerId)) : [];
      const ids = new Set(myCust.map((c) => c.id));
      rows = rows.filter((d) => d.customerId && ids.has(d.customerId));
    }
    if (customerIdParam) {
      rows = rows.filter((d) => d.customerId === customerIdParam);
    }
    res.json(rows);
  } catch (err) {
    console.error('List documents error:', err);
    res.status(500).json({ error: 'Unable to load documents.' });
  }
});

app.post('/api/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { customerId, vehicleId, docType, fileName, mimeType, fileDataUrl } = req.body;
    if (!docType || !fileName || !mimeType || !fileDataUrl || !isSafeDataOrHttpUrl(fileDataUrl)) {
      return res.status(400).json({ error: 'Valid document type, file name, MIME type, and file data are required.' });
    }
    const targetCustomerId = user.roleName === 'customer' ? user.customerId : Number(customerId);
    if (!targetCustomerId) {
      return res.status(400).json({ error: 'Customer ID is required.' });
    }
    if (user.roleName === 'dealer') {
      const targetCust = await db.select().from(customers).where(eq(customers.id, targetCustomerId)).limit(1);
      if (targetCust.length === 0 || !user.dealerId || targetCust[0].dealerId !== user.dealerId) {
        return res.status(403).json({ error: 'Dealers can only upload documents for their own customers.' });
      }
    }

    const [created] = await db
      .insert(documents)
      .values({
        customerId: targetCustomerId,
        vehicleId: vehicleId ? Number(vehicleId) : null,
        docType: String(docType),
        fileName: String(fileName),
        mimeType: String(mimeType),
        fileDataUrl: String(fileDataUrl),
        uploadedByUserId: user.id,
      })
      .returning();

    await recordAuditLog(user, 'UPLOAD_DOCUMENT', 'document', created.id, `Uploaded ${docType} (${fileName})`);
    res.status(201).json(created);
  } catch (err) {
    console.error('Upload document error:', err);
    res.status(500).json({ error: 'Failed to upload document.' });
  }
});

// ============================================================================
// VEHICLES
// ============================================================================

app.get('/api/vehicles', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const search = String(req.query.q || '').trim().toLowerCase();
    let rows = await db.select().from(vehicles).orderBy(desc(vehicles.createdAt));

    if (user.roleName === 'dealer') {
      rows = rows.filter((v) => Boolean(user.dealerId) && v.dealerId === user.dealerId);
    } else if (user.roleName === 'customer') {
      rows = rows.filter((v) => Boolean(user.customerId) && v.customerId === user.customerId);
    }
    if (search) {
      rows = rows.filter(
        (v) =>
          v.registrationNumber.toLowerCase().includes(search) ||
          v.ownerName.toLowerCase().includes(search) ||
          v.vehicleModel.toLowerCase().includes(search)
      );
    }
    res.json(rows);
  } catch (err) {
    console.error('List vehicles error:', err);
    res.status(500).json({ error: 'Unable to load vehicles.' });
  }
});

app.post(
  '/api/vehicles',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const {
        customerId,
        deviceId,
        registrationNumber,
        vehicleType,
        vehicleCategory,
        ownerName,
        chassisNumber,
        engineNumber,
        vehicleModel,
        state,
        permitNumber,
        permitType,
        permitValidity,
        fitnessValidity,
      } = req.body;

      if (!customerId || !registrationNumber || !vehicleType || !vehicleCategory || !ownerName || !chassisNumber || !engineNumber || !vehicleModel || !state) {
        return res.status(400).json({ error: 'All vehicle registration and chassis/engine details are required.' });
      }

      const cust = await db.select().from(customers).where(eq(customers.id, Number(customerId))).limit(1);
      if (cust.length === 0) return res.status(404).json({ error: 'Customer not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || cust[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Dealers can only add vehicles for their own customers.' });
      }

      const [created] = await db
        .insert(vehicles)
        .values({
          customerId: cust[0].id,
          dealerId: user.roleName === 'dealer' ? user.dealerId : cust[0].dealerId,
          registrationNumber: String(registrationNumber).trim().toUpperCase(),
          vehicleType: String(vehicleType).trim(),
          vehicleCategory: String(vehicleCategory).trim(),
          ownerName: String(ownerName).trim(),
          chassisNumber: String(chassisNumber).trim().toUpperCase(),
          engineNumber: String(engineNumber).trim().toUpperCase(),
          vehicleModel: String(vehicleModel).trim(),
          state: String(state).trim(),
          permitNumber: permitNumber ? String(permitNumber).trim() : null,
          permitType: permitType ? String(permitType).trim() : null,
          permitValidity: permitValidity || null,
          fitnessValidity: fitnessValidity || null,
        })
        .returning();

      if (deviceId) {
        const devIdNum = Number(deviceId);
        const devRows = await db.select().from(gpsDevices).where(eq(gpsDevices.id, devIdNum)).limit(1);
        if (devRows.length > 0 && (user.roleName !== 'dealer' || devRows[0].dealerId === user.dealerId)) {
          await db
            .update(gpsDevices)
            .set({
              vehicleId: created.id,
              customerId: created.customerId,
            })
            .where(eq(gpsDevices.id, devIdNum));

          await db.insert(gpsTrackingData).values({
            deviceId: devIdNum,
            vehicleId: created.id,
            latitude: 28.4421 + (Math.random() - 0.5) * 0.12,
            longitude: 77.0156 + (Math.random() - 0.5) * 0.12,
            speed: 42,
            heading: 90,
            ignitionOn: true,
            locationName: `${created.state} Hub — Fitment Calibrated`,
            isDemo: devRows[0].isDemo,
          });
        }
      }

      await recordAuditLog(user, 'CREATE_VEHICLE', 'vehicle', created.id, `Added vehicle ${created.registrationNumber}`);
      res.status(201).json(created);
    } catch (err) {
      console.error('Create vehicle error:', err);
      res.status(500).json({ error: 'Failed to add vehicle. Registration number may already exist.' });
    }
  }
);

app.put(
  '/api/vehicles/:id',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const user = req.authUser!;
      const existing = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Vehicle not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || existing[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const body = req.body;
      const [updated] = await db
        .update(vehicles)
        .set({
          registrationNumber: body.registrationNumber ? String(body.registrationNumber).toUpperCase() : existing[0].registrationNumber,
          vehicleType: body.vehicleType ?? existing[0].vehicleType,
          vehicleCategory: body.vehicleCategory ?? existing[0].vehicleCategory,
          ownerName: body.ownerName ?? existing[0].ownerName,
          chassisNumber: body.chassisNumber ?? existing[0].chassisNumber,
          engineNumber: body.engineNumber ?? existing[0].engineNumber,
          vehicleModel: body.vehicleModel ?? existing[0].vehicleModel,
          state: body.state ?? existing[0].state,
          permitNumber: body.permitNumber !== undefined ? body.permitNumber : existing[0].permitNumber,
          permitType: body.permitType !== undefined ? body.permitType : existing[0].permitType,
          permitValidity: body.permitValidity !== undefined ? body.permitValidity : existing[0].permitValidity,
          fitnessValidity: body.fitnessValidity !== undefined ? body.fitnessValidity : existing[0].fitnessValidity,
        })
        .where(eq(vehicles.id, id))
        .returning();

      res.json(updated);
    } catch (err) {
      console.error('Update vehicle error:', err);
      res.status(500).json({ error: 'Failed to update vehicle.' });
    }
  }
);

// ============================================================================
// GPS DEVICES
// ============================================================================

app.get('/api/devices', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let rows = await db.select().from(gpsDevices).orderBy(desc(gpsDevices.createdAt));
    if (user.roleName === 'dealer') {
      rows = rows.filter((d) => Boolean(user.dealerId) && d.dealerId === user.dealerId);
    } else if (user.roleName === 'customer') {
      rows = rows.filter((d) => Boolean(user.customerId) && d.customerId === user.customerId);
    }
    res.json(rows);
  } catch (err) {
    console.error('List devices error:', err);
    res.status(500).json({ error: 'Unable to load GPS devices.' });
  }
});

app.post(
  '/api/devices',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const {
        imei,
        serialNumber,
        manufacturer,
        model,
        simNumber,
        simProvider,
        installationDate,
        activationDate,
        validityDate,
        vehicleId,
        customerId,
        isDemo,
      } = req.body;

      if (!imei || !serialNumber || !manufacturer || !model || !simNumber || !installationDate || !activationDate || !validityDate) {
        return res.status(400).json({ error: 'All GPS device hardware, SIM, and date fields are required.' });
      }

      if (user.roleName === 'dealer') {
        if (!user.dealerId) return res.status(403).json({ error: 'Dealer account required.' });
        if (customerId) {
          const custRows = await db.select().from(customers).where(eq(customers.id, Number(customerId))).limit(1);
          if (custRows.length === 0 || custRows[0].dealerId !== user.dealerId) {
            return res.status(403).json({ error: 'Dealers can only assign devices to their own customers.' });
          }
        }
        if (vehicleId) {
          const vehRows = await db.select().from(vehicles).where(eq(vehicles.id, Number(vehicleId))).limit(1);
          if (vehRows.length === 0 || vehRows[0].dealerId !== user.dealerId) {
            return res.status(403).json({ error: 'Dealers can only map devices to their own vehicles.' });
          }
        }
      }

      const { daysLeft } = computeCertificateStatus(validityDate);
      const status = daysLeft < 0 ? 'expired' : 'active';

      const [created] = await db
        .insert(gpsDevices)
        .values({
          imei: String(imei).trim(),
          serialNumber: String(serialNumber).trim().toUpperCase(),
          manufacturer: String(manufacturer).trim(),
          model: String(model).trim(),
          simNumber: String(simNumber).trim(),
          simProvider: simProvider ? String(simProvider).trim() : 'Airtel M2M',
          installationDate: String(installationDate),
          activationDate: String(activationDate),
          validityDate: String(validityDate),
          status,
          vehicleId: vehicleId ? Number(vehicleId) : null,
          customerId: customerId ? Number(customerId) : null,
          dealerId: user.roleName === 'dealer' ? user.dealerId : null,
          isDemo: Boolean(isDemo),
        })
        .returning();

      // Seed initial tracking point if mapped to a vehicle so it appears on live map
      if (created.vehicleId) {
        await db.insert(gpsTrackingData).values({
          deviceId: created.id,
          vehicleId: created.vehicleId,
          latitude: 19.076 + (Math.random() - 0.5) * 0.2,
          longitude: 72.8777 + (Math.random() - 0.5) * 0.2,
          speed: 45,
          heading: 90,
          ignitionOn: true,
          locationName: 'Initial Fitment Calibration Location',
          isDemo: created.isDemo,
        });
      }

      await recordAuditLog(user, 'REGISTER_DEVICE', 'gps_device', created.id, `Registered IMEI ${created.imei}`);
      res.status(201).json(created);
    } catch (err) {
      console.error('Create device error:', err);
      res.status(500).json({ error: 'Failed to register GPS device. IMEI or Serial Number may already exist.' });
    }
  }
);

app.put(
  '/api/devices/:id',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const user = req.authUser!;
      const existing = await db.select().from(gpsDevices).where(eq(gpsDevices.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Device not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || existing[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const b = req.body;
      const [updated] = await db
        .update(gpsDevices)
        .set({
          simNumber: b.simNumber ?? existing[0].simNumber,
          simProvider: b.simProvider ?? existing[0].simProvider,
          validityDate: b.validityDate ?? existing[0].validityDate,
          status: b.status ?? existing[0].status,
          vehicleId: b.vehicleId !== undefined ? (b.vehicleId ? Number(b.vehicleId) : null) : existing[0].vehicleId,
          customerId: b.customerId !== undefined ? (b.customerId ? Number(b.customerId) : null) : existing[0].customerId,
        })
        .where(eq(gpsDevices.id, id))
        .returning();

      res.json(updated);
    } catch (err) {
      console.error('Update device error:', err);
      res.status(500).json({ error: 'Failed to update device.' });
    }
  }
);

// ============================================================================
// FITMENT CERTIFICATES & EXPIRY
// ============================================================================

app.get('/api/certificates', requireAuth, async (req: AuthRequest, res) => {
  try {
    await syncExpiryAndGenerateAlerts();
    const user = req.authUser!;
    const q = String(req.query.q || '').trim().toLowerCase();

    const [allCerts, allCust, allVeh, allDev, allLogos] = await Promise.all([
      db.select().from(certificates).orderBy(desc(certificates.createdAt)),
      db.select().from(customers),
      db.select().from(vehicles),
      db.select().from(gpsDevices),
      db.select().from(certificateLogos).orderBy(certificateLogos.slotNumber),
    ]);

    let scoped = allCerts;
    if (user.roleName === 'dealer') {
      scoped = scoped.filter((c) => Boolean(user.dealerId) && c.dealerId === user.dealerId);
    } else if (user.roleName === 'customer') {
      scoped = scoped.filter((c) => Boolean(user.customerId) && c.customerId === user.customerId);
    }

    const enriched = scoped
      .map((c) => {
        const cust = allCust.find((x) => x.id === c.customerId);
        const veh = allVeh.find((x) => x.id === c.vehicleId);
        const dev = allDev.find((x) => x.id === c.deviceId);
        const { status, daysLeft } = computeCertificateStatus(c.validTillDate);
        return {
          ...c,
          status,
          daysLeft,
          customer: cust || null,
          vehicle: veh || null,
          device: dev || null,
          activeLogos: allLogos.filter(
            (l) => l.isEnabled && l.showOnCertificate && c.selectedLogoSlots.includes(l.slotNumber)
          ),
        };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.certificateNumber.toLowerCase().includes(q) ||
          item.vehicle?.registrationNumber.toLowerCase().includes(q) ||
          item.customer?.companyName.toLowerCase().includes(q) ||
          item.device?.imei.toLowerCase().includes(q)
        );
      });

    res.json(enriched);
  } catch (err) {
    console.error('List certificates error:', err);
    res.status(500).json({ error: 'Unable to load certificates.' });
  }
});

app.post(
  '/api/certificates',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;

      // Check dealer authorization
      if (user.roleName === 'dealer' && user.dealerId) {
        const dRows = await db.select().from(dealers).where(eq(dealers.id, user.dealerId)).limit(1);
        if (dRows.length === 0 || !dRows[0].canGenerateCertificate) {
          return res.status(403).json({ error: 'Certificate generation is not enabled for your dealer account.' });
        }
      }

      const {
        customerId,
        vehicleId,
        deviceId,
        installationDate,
        validFromDate,
        validTillDate,
        selectedLogoSlots,
        authorizedSignatory,
        rtoCode,
        remarks,
      } = req.body;

      if (!customerId || !vehicleId || !deviceId || !installationDate || !validFromDate || !validTillDate) {
        return res.status(400).json({ error: 'Customer, vehicle, device, and validity dates are required.' });
      }

      if (user.roleName === 'dealer') {
        if (!user.dealerId) return res.status(403).json({ error: 'Dealer account required.' });
        const [custRows, vehRows, devRows] = await Promise.all([
          db.select().from(customers).where(eq(customers.id, Number(customerId))).limit(1),
          db.select().from(vehicles).where(eq(vehicles.id, Number(vehicleId))).limit(1),
          db.select().from(gpsDevices).where(eq(gpsDevices.id, Number(deviceId))).limit(1),
        ]);
        if (
          custRows.length === 0 ||
          vehRows.length === 0 ||
          devRows.length === 0 ||
          custRows[0].dealerId !== user.dealerId ||
          vehRows[0].dealerId !== user.dealerId ||
          devRows[0].dealerId !== user.dealerId
        ) {
          return res.status(403).json({
            error: 'Dealers can only issue certificates for their own customers, vehicles, and devices.',
          });
        }
      }

      const year = new Date().getFullYear();
      const randSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const certificateNumber = `DTS-CERT-${year}-${randSuffix}`;
      const qrVerifyToken = `DTSQR${year}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const { status } = computeCertificateStatus(validTillDate);

      const slots = Array.isArray(selectedLogoSlots) && selectedLogoSlots.length > 0
        ? selectedLogoSlots.map(Number).filter((n) => n >= 1 && n <= 4)
        : [1];

      const [created] = await db
        .insert(certificates)
        .values({
          certificateNumber,
          customerId: Number(customerId),
          vehicleId: Number(vehicleId),
          deviceId: Number(deviceId),
          dealerId: user.roleName === 'dealer' ? user.dealerId : null,
          generatedByUserId: user.id,
          installationDate: String(installationDate),
          validFromDate: String(validFromDate),
          validTillDate: String(validTillDate),
          status,
          qrVerifyToken,
          selectedLogoSlots: slots,
          authorizedSignatory: authorizedSignatory || 'Akshay (Founder & Director)',
          rtoCode: rtoCode || 'HR-26 Gurgaon',
          remarks: remarks || 'AIS-140 VLTD & Emergency SOS Switch calibrated and verified.',
        })
        .returning();

      await syncExpiryAndGenerateAlerts();
      await recordAuditLog(user, 'GENERATE_CERTIFICATE', 'certificate', created.id, `Issued ${created.certificateNumber}`);
      res.status(201).json(created);
    } catch (err) {
      console.error('Generate certificate error:', err);
      res.status(500).json({ error: 'Failed to generate certificate.' });
    }
  }
);

app.put(
  '/api/certificates/:id',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const user = req.authUser!;
      const existing = await db.select().from(certificates).where(eq(certificates.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Certificate not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || existing[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const b = req.body;
      const nextValidTill = b.validTillDate ?? existing[0].validTillDate;
      const { status } = computeCertificateStatus(nextValidTill);

      const [updated] = await db
        .update(certificates)
        .set({
          validFromDate: b.validFromDate ?? existing[0].validFromDate,
          validTillDate: nextValidTill,
          status,
          selectedLogoSlots: Array.isArray(b.selectedLogoSlots) ? b.selectedLogoSlots : existing[0].selectedLogoSlots,
          authorizedSignatory: b.authorizedSignatory ?? existing[0].authorizedSignatory,
          rtoCode: b.rtoCode ?? existing[0].rtoCode,
          remarks: b.remarks ?? existing[0].remarks,
          updatedAt: new Date(),
        })
        .where(eq(certificates.id, id))
        .returning();

      await syncExpiryAndGenerateAlerts();
      await recordAuditLog(user, 'UPDATE_CERTIFICATE', 'certificate', id, `Updated ${updated.certificateNumber}`);
      res.json(updated);
    } catch (err) {
      console.error('Update certificate error:', err);
      res.status(500).json({ error: 'Failed to update certificate.' });
    }
  }
);

app.post(
  '/api/certificates/:id/renew',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const user = req.authUser!;
      const existing = await db.select().from(certificates).where(eq(certificates.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Certificate not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || existing[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const months = Number(req.body.months || 12);
      const base = new Date();
      const fromStr = base.toISOString().slice(0, 10);
      base.setMonth(base.getMonth() + months);
      const tillStr = base.toISOString().slice(0, 10);

      const [renewed] = await db
        .update(certificates)
        .set({
          validFromDate: fromStr,
          validTillDate: tillStr,
          status: 'ACTIVE',
          updatedAt: new Date(),
        })
        .where(eq(certificates.id, id))
        .returning();

      await db
        .update(gpsDevices)
        .set({ validityDate: tillStr, status: 'active' })
        .where(eq(gpsDevices.id, existing[0].deviceId));

      await syncExpiryAndGenerateAlerts();
      await recordAuditLog(user, 'RENEW_CERTIFICATE', 'certificate', id, `Renewed ${renewed.certificateNumber} until ${tillStr}`);
      res.json(renewed);
    } catch (err) {
      console.error('Renew certificate error:', err);
      res.status(500).json({ error: 'Failed to renew certificate.' });
    }
  }
);

// ============================================================================
// LOGO MANAGEMENT (LOGO 1 - LOGO 4)
// ============================================================================

app.get('/api/logos', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(certificateLogos).orderBy(certificateLogos.slotNumber);
    res.json(rows);
  } catch (err) {
    console.error('List logos error:', err);
    res.status(500).json({ error: 'Unable to load logo configuration.' });
  }
});

app.put(
  '/api/logos/:slotNumber',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const slotNumber = Number(req.params.slotNumber);
      if (![1, 2, 3, 4].includes(slotNumber)) {
        return res.status(400).json({ error: 'Logo slot must be between 1 and 4.' });
      }

      const {
        label,
        fileName,
        mimeType,
        imageDataUrl,
        isEnabled,
        showOnWebsite,
        showOnCertificate,
        showOnDashboard,
        showOnInvoice,
        showOnReports,
      } = req.body;

      if (imageDataUrl && !isSafeDataOrHttpUrl(imageDataUrl)) {
        return res.status(400).json({ error: 'Invalid image format.' });
      }

      const existing = await db
        .select()
        .from(certificateLogos)
        .where(eq(certificateLogos.slotNumber, slotNumber))
        .limit(1);

      if (existing.length === 0) {
        const [created] = await db
          .insert(certificateLogos)
          .values({
            slotNumber,
            label: label || `LOGO ${slotNumber}`,
            fileName: fileName || `logo-${slotNumber}.png`,
            mimeType: mimeType || 'image/png',
            imageDataUrl: imageDataUrl || '',
            isEnabled: Boolean(isEnabled ?? true),
            showOnWebsite: Boolean(showOnWebsite),
            showOnCertificate: Boolean(showOnCertificate ?? true),
            showOnDashboard: Boolean(showOnDashboard),
            showOnInvoice: Boolean(showOnInvoice),
            showOnReports: Boolean(showOnReports),
          })
          .returning();
        return res.json(created);
      }

      const cur = existing[0];
      const [updated] = await db
        .update(certificateLogos)
        .set({
          label: label ?? cur.label,
          fileName: fileName ?? cur.fileName,
          mimeType: mimeType ?? cur.mimeType,
          imageDataUrl: imageDataUrl ?? cur.imageDataUrl,
          isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : cur.isEnabled,
          showOnWebsite: showOnWebsite !== undefined ? Boolean(showOnWebsite) : cur.showOnWebsite,
          showOnCertificate: showOnCertificate !== undefined ? Boolean(showOnCertificate) : cur.showOnCertificate,
          showOnDashboard: showOnDashboard !== undefined ? Boolean(showOnDashboard) : cur.showOnDashboard,
          showOnInvoice: showOnInvoice !== undefined ? Boolean(showOnInvoice) : cur.showOnInvoice,
          showOnReports: showOnReports !== undefined ? Boolean(showOnReports) : cur.showOnReports,
          updatedAt: new Date(),
        })
        .where(eq(certificateLogos.slotNumber, slotNumber))
        .returning();

      await recordAuditLog(req.authUser!, 'UPDATE_LOGO', 'certificate_logo', slotNumber, `Updated LOGO ${slotNumber} placement/asset`);
      res.json(updated);
    } catch (err) {
      console.error('Update logo error:', err);
      res.status(500).json({ error: 'Failed to update logo slot.' });
    }
  }
);

app.delete(
  '/api/logos/:slotNumber',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const slotNumber = Number(req.params.slotNumber);
      const blankSvg =
        'data:image/svg+xml;utf8,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 64"><rect width="180" height="64" rx="8" fill="#F1F5F9" stroke="#CBD5E1" stroke-dasharray="4 4"/><text x="90" y="36" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" fill="#64748B">LOGO ${slotNumber} CLEARED</text></svg>`
        );

      const [updated] = await db
        .update(certificateLogos)
        .set({
          imageDataUrl: blankSvg,
          fileName: `slot-${slotNumber}-empty.svg`,
          isEnabled: false,
          showOnWebsite: false,
          showOnCertificate: false,
          showOnDashboard: false,
          showOnInvoice: false,
          showOnReports: false,
          updatedAt: new Date(),
        })
        .where(eq(certificateLogos.slotNumber, slotNumber))
        .returning();

      await recordAuditLog(req.authUser!, 'CLEAR_LOGO', 'certificate_logo', slotNumber, `Cleared LOGO ${slotNumber}`);
      res.json(updated);
    } catch (err) {
      console.error('Delete logo error:', err);
      res.status(500).json({ error: 'Failed to clear logo slot.' });
    }
  }
);

// ============================================================================
// DEALERS MANAGEMENT
// ============================================================================

app.get(
  '/api/dealers',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      let rows = await db.select().from(dealers).orderBy(desc(dealers.createdAt));
      if (user.roleName === 'dealer') {
        rows = rows.filter((d) => Boolean(user.dealerId) && d.id === user.dealerId);
      }
      res.json(rows);
    } catch (err) {
      console.error('List dealers error:', err);
      res.status(500).json({ error: 'Unable to load dealers.' });
    }
  }
);

app.post(
  '/api/dealers',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { companyName, contactPerson, mobile, email, address, city, state, gstNumber, canGenerateCertificate, commissionRate, loginPassword } =
        req.body;
      if (!companyName || !contactPerson || !mobile || !email || !address || !city || !state) {
        return res.status(400).json({ error: 'Required dealer details missing.' });
      }
      const normEmail = String(email).trim().toLowerCase();
      const dealerCode = `DTS-DLR-${String(state).slice(0, 2).toUpperCase()}${Math.floor(1000 + Math.random() * 9000)}`;

      const [created] = await db
        .insert(dealers)
        .values({
          dealerCode,
          companyName: String(companyName).trim(),
          contactPerson: String(contactPerson).trim(),
          mobile: String(mobile).trim(),
          email: normEmail,
          address: String(address).trim(),
          city: String(city).trim(),
          state: String(state).trim(),
          gstNumber: gstNumber ? String(gstNumber).trim() : null,
          canGenerateCertificate: canGenerateCertificate !== undefined ? Boolean(canGenerateCertificate) : true,
          commissionRate: commissionRate ? String(commissionRate) : '12.00',
          status: 'active',
        })
        .returning();

      if (loginPassword && String(loginPassword).length >= 8) {
        const dealerRole = await db.select().from(roles).where(eq(roles.name, 'dealer')).limit(1);
        const hash = await bcrypt.hash(String(loginPassword), 12);
        await db
          .insert(users)
          .values({
            email: normEmail,
            passwordHash: hash,
            fullName: created.contactPerson,
            mobile: created.mobile,
            roleId: dealerRole[0]?.id ?? null,
            roleName: 'dealer',
            dealerId: created.id,
            isActive: true,
          })
          .onConflictDoNothing();
      }

      await recordAuditLog(req.authUser!, 'CREATE_DEALER', 'dealer', created.id, `Added dealer ${created.companyName}`);
      res.status(201).json(created);
    } catch (err) {
      console.error('Create dealer error:', err);
      res.status(500).json({ error: 'Failed to create dealer.' });
    }
  }
);

app.patch(
  '/api/dealers/:id',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const existing = await db.select().from(dealers).where(eq(dealers.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Dealer not found.' });

      const b = req.body;
      const [updated] = await db
        .update(dealers)
        .set({
          canGenerateCertificate:
            b.canGenerateCertificate !== undefined ? Boolean(b.canGenerateCertificate) : existing[0].canGenerateCertificate,
          status: b.status ?? existing[0].status,
          commissionRate: b.commissionRate ?? existing[0].commissionRate,
        })
        .where(eq(dealers.id, id))
        .returning();

      await recordAuditLog(req.authUser!, 'UPDATE_DEALER', 'dealer', id, `Updated dealer ${updated.companyName}`);
      res.json(updated);
    } catch (err) {
      console.error('Update dealer error:', err);
      res.status(500).json({ error: 'Failed to update dealer.' });
    }
  }
);

// ============================================================================
// GPS LIVE TRACKING, ROUTE HISTORY, GEOFENCES & PROVIDER SETTINGS
// ============================================================================

app.get(
  '/api/tracking/live',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const regQuery = String(req.query.reg || '').trim().toLowerCase();

    const [allVeh, allDev, allCust, allPoints, allFences] = await Promise.all([
      db.select().from(vehicles),
      db.select().from(gpsDevices),
      db.select().from(customers),
      db.select().from(gpsTrackingData).orderBy(desc(gpsTrackingData.recordedAt)).limit(200),
      db.select().from(geofences),
    ]);

    let scopedVeh = allVeh;
    if (user.roleName === 'dealer') {
      scopedVeh = scopedVeh.filter((v) => Boolean(user.dealerId) && v.dealerId === user.dealerId);
    } else if (user.roleName === 'customer') {
      scopedVeh = scopedVeh.filter((v) => Boolean(user.customerId) && v.customerId === user.customerId);
    }

    if (regQuery) {
      scopedVeh = scopedVeh.filter((v) => v.registrationNumber.toLowerCase().includes(regQuery));
    }

    const latestByVehicle: Record<number, typeof gpsTrackingData.$inferSelect> = {};
    for (const pt of allPoints) {
      if (!latestByVehicle[pt.vehicleId]) {
        latestByVehicle[pt.vehicleId] = pt;
      }
    }

    const fleet = scopedVeh.map((v) => {
      const dev = allDev.find((d) => d.vehicleId === v.id);
      const cust = allCust.find((c) => c.id === v.customerId);
      const latest = latestByVehicle[v.id];
      const fences = allFences.filter((f) => f.vehicleId === v.id && f.isActive);
      return {
        vehicle: v,
        device: dev || null,
        customer: cust || null,
        latestPosition: latest || null,
        geofences: fences,
      };
    });

    res.json(fleet);
  } catch (err) {
    console.error('Live tracking error:', err);
    res.status(500).json({ error: 'Unable to load live fleet tracking.' });
  }
});

app.get(
  '/api/tracking/history/:vehicleId',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
  try {
    const vehicleId = Number(req.params.vehicleId);
    const user = req.authUser!;

    const veh = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
    if (veh.length === 0) return res.status(404).json({ error: 'Vehicle not found.' });
    if (user.roleName === 'dealer' && veh[0].dealerId !== user.dealerId) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (user.roleName === 'customer' && veh[0].customerId !== user.customerId) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const history = await db
      .select()
      .from(gpsTrackingData)
      .where(eq(gpsTrackingData.vehicleId, vehicleId))
      .orderBy(gpsTrackingData.recordedAt)
      .limit(120);

    res.json(history);
  } catch (err) {
    console.error('Tracking history error:', err);
    res.status(500).json({ error: 'Unable to load route playback history.' });
  }
});

app.post(
  '/api/tracking/simulate-tick',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let scopedIds: number[] | undefined = undefined;
    if (user.roleName === 'dealer' && user.dealerId) {
      const rows = await db.select().from(vehicles).where(eq(vehicles.dealerId, user.dealerId));
      scopedIds = rows.map((r) => r.id);
    }
    const updatedCount = await simulateDemoFleetTick(scopedIds);
    res.json({ updatedCount, isDemo: true });
  } catch (err) {
    console.error('Simulate tick error:', err);
    res.status(500).json({ error: 'Demo telemetry update failed.' });
  }
});

app.post(
  '/api/tracking/panic-test/:vehicleId',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const vehicleId = Number(req.params.vehicleId);
    const vehRows = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
    if (vehRows.length === 0) return res.status(404).json({ error: 'Vehicle not found.' });
    if (user.roleName === 'dealer' && (!user.dealerId || vehRows[0].dealerId !== user.dealerId)) {
      return res.status(403).json({ error: 'Dealers can only trigger alerts for their own vehicles.' });
    }
    const devRows = await db.select().from(gpsDevices).where(eq(gpsDevices.vehicleId, vehicleId)).limit(1);
    if (devRows.length === 0) return res.status(404).json({ error: 'No GPS device mapped to this vehicle.' });

    const last = await db
      .select()
      .from(gpsTrackingData)
      .where(eq(gpsTrackingData.vehicleId, vehicleId))
      .orderBy(desc(gpsTrackingData.recordedAt))
      .limit(1);

    const result = await processTelemetryPacket({
      imei: devRows[0].imei,
      latitude: last[0]?.latitude ?? 18.7546,
      longitude: last[0]?.longitude ?? 73.4062,
      speed: last[0]?.speed ?? 55,
      heading: last[0]?.heading ?? 90,
      ignitionOn: true,
      locationName: last[0]?.locationName ?? 'Highway Corridor',
      panicTriggered: true,
      isDemo: true,
    });
    res.json(result);
  } catch (err) {
    console.error('Panic test error:', err);
    res.status(500).json({ error: 'Panic alert trigger failed.' });
  }
});

// Geofences
app.get('/api/geofences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let rows = await db.select().from(geofences).orderBy(desc(geofences.createdAt));
    if (user.roleName === 'customer') {
      rows = rows.filter((g) => Boolean(user.customerId) && g.customerId === user.customerId);
    } else if (user.roleName === 'dealer') {
      const [myVeh, myCust] = user.dealerId
        ? await Promise.all([
            db.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.dealerId, user.dealerId)),
            db.select({ id: customers.id }).from(customers).where(eq(customers.dealerId, user.dealerId)),
          ])
        : [[], []];
      const vehIds = new Set(myVeh.map((v) => v.id));
      const custIds = new Set(myCust.map((c) => c.id));
      rows = rows.filter(
        (g) => (g.vehicleId !== null && vehIds.has(g.vehicleId)) || (g.customerId !== null && custIds.has(g.customerId))
      );
    }
    res.json(rows);
  } catch (err) {
    console.error('List geofences error:', err);
    res.status(500).json({ error: 'Unable to load geofences.' });
  }
});

app.post(
  '/api/geofences',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const { vehicleId, name, centerLat, centerLng, radiusMeters } = req.body;
      if (!vehicleId || !name || !Number.isFinite(Number(centerLat)) || !Number.isFinite(Number(centerLng))) {
        return res.status(400).json({ error: 'Vehicle, geofence name, and coordinates are required.' });
      }
      const veh = await db.select().from(vehicles).where(eq(vehicles.id, Number(vehicleId))).limit(1);
      if (veh.length === 0) return res.status(404).json({ error: 'Vehicle not found.' });
      if (user.roleName === 'dealer' && (!user.dealerId || veh[0].dealerId !== user.dealerId)) {
        return res.status(403).json({ error: 'Dealers can only create geofences for their own vehicles.' });
      }

      const [created] = await db
        .insert(geofences)
        .values({
          vehicleId: veh[0].id,
          customerId: veh[0].customerId,
          name: String(name).trim(),
          centerLat: Number(centerLat),
          centerLng: Number(centerLng),
          radiusMeters: Number(radiusMeters || 10000),
          isActive: true,
        })
        .returning();

      res.status(201).json(created);
    } catch (err) {
      console.error('Create geofence error:', err);
      res.status(500).json({ error: 'Failed to create geofence.' });
    }
  }
);

app.delete(
  '/api/geofences/:id',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const id = Number(req.params.id);
      const existing = await db.select().from(geofences).where(eq(geofences.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Geofence not found.' });
      if (user.roleName === 'dealer') {
        if (!user.dealerId) return res.status(403).json({ error: 'Access denied.' });
        const veh = existing[0].vehicleId
          ? await db.select().from(vehicles).where(eq(vehicles.id, existing[0].vehicleId)).limit(1)
          : [];
        if (veh.length === 0 || veh[0].dealerId !== user.dealerId) {
          return res.status(403).json({ error: 'Dealers can only delete their own geofences.' });
        }
      }
      await db.delete(geofences).where(eq(geofences.id, id));
      res.json({ deleted: true });
    } catch (err) {
      console.error('Delete geofence error:', err);
      res.status(500).json({ error: 'Failed to delete geofence.' });
    }
  }
);

// GPS API Integration Settings (Admin / Super Admin)
app.get(
  '/api/providers',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (_req, res) => {
    try {
      const rows = await db.select().from(gpsProviders).orderBy(desc(gpsProviders.createdAt));
      // Never return plaintext API keys or webhook secrets in responses
      const masked = rows.map((p) => ({
        id: p.id,
        providerName: p.providerName,
        protocolType: p.protocolType,
        baseUrl: p.baseUrl,
        hasApiKey: Boolean(p.apiKeyEncrypted),
        hasWebhookSecret: Boolean(p.webhookSecret),
        pollingIntervalSec: p.pollingIntervalSec,
        isActive: p.isActive,
        isDemoMode: p.isDemoMode,
        lastSyncAt: p.lastSyncAt,
        createdAt: p.createdAt,
      }));
      res.json(masked);
    } catch (err) {
      console.error('List providers error:', err);
      res.status(500).json({ error: 'Unable to load GPS provider settings.' });
    }
  }
);

app.post(
  '/api/providers',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const { providerName, protocolType, baseUrl, apiKey, webhookSecret, pollingIntervalSec, isActive, isDemoMode } =
        req.body;
      if (!providerName || !protocolType || !baseUrl) {
        return res.status(400).json({ error: 'Provider name, protocol type, and endpoint URL are required.' });
      }
      if (!validateExternalProviderUrl(String(baseUrl))) {
        return res.status(400).json({ error: 'Endpoint URL must be a valid public http(s) URL.' });
      }

      const [created] = await db
        .insert(gpsProviders)
        .values({
          providerName: String(providerName).trim(),
          protocolType: String(protocolType).trim(),
          baseUrl: String(baseUrl).trim(),
          apiKeyEncrypted: apiKey ? String(apiKey).trim() : null,
          webhookSecret: webhookSecret ? String(webhookSecret).trim() : null,
          pollingIntervalSec: Number(pollingIntervalSec || 15),
          isActive: Boolean(isActive ?? true),
          isDemoMode: Boolean(isDemoMode ?? false),
        })
        .returning();

      await recordAuditLog(req.authUser!, 'CREATE_GPS_PROVIDER', 'gps_provider', created.id, `Added GPS provider ${created.providerName}`);
      res.status(201).json({
        id: created.id,
        providerName: created.providerName,
        protocolType: created.protocolType,
        baseUrl: created.baseUrl,
        hasApiKey: Boolean(created.apiKeyEncrypted),
        hasWebhookSecret: Boolean(created.webhookSecret),
        pollingIntervalSec: created.pollingIntervalSec,
        isActive: created.isActive,
        isDemoMode: created.isDemoMode,
      });
    } catch (err) {
      console.error('Create provider error:', err);
      res.status(500).json({ error: 'Failed to save GPS provider configuration.' });
    }
  }
);

app.put(
  '/api/providers/:id',
  requireAuth,
  requireRoles('super_admin', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const existing = await db.select().from(gpsProviders).where(eq(gpsProviders.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Provider not found.' });

      const b = req.body;
      if (b.baseUrl && !validateExternalProviderUrl(String(b.baseUrl))) {
        return res.status(400).json({ error: 'Endpoint URL must be a valid public http(s) URL.' });
      }

      const [updated] = await db
        .update(gpsProviders)
        .set({
          providerName: b.providerName ?? existing[0].providerName,
          protocolType: b.protocolType ?? existing[0].protocolType,
          baseUrl: b.baseUrl ?? existing[0].baseUrl,
          apiKeyEncrypted: b.apiKey ? String(b.apiKey).trim() : existing[0].apiKeyEncrypted,
          webhookSecret: b.webhookSecret ? String(b.webhookSecret).trim() : existing[0].webhookSecret,
          pollingIntervalSec: b.pollingIntervalSec ? Number(b.pollingIntervalSec) : existing[0].pollingIntervalSec,
          isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing[0].isActive,
          isDemoMode: b.isDemoMode !== undefined ? Boolean(b.isDemoMode) : existing[0].isDemoMode,
        })
        .where(eq(gpsProviders.id, id))
        .returning();

      await recordAuditLog(req.authUser!, 'UPDATE_GPS_PROVIDER', 'gps_provider', id, `Updated provider ${updated.providerName}`);
      res.json({
        id: updated.id,
        providerName: updated.providerName,
        protocolType: updated.protocolType,
        baseUrl: updated.baseUrl,
        hasApiKey: Boolean(updated.apiKeyEncrypted),
        hasWebhookSecret: Boolean(updated.webhookSecret),
        pollingIntervalSec: updated.pollingIntervalSec,
        isActive: updated.isActive,
        isDemoMode: updated.isDemoMode,
      });
    } catch (err) {
      console.error('Update provider error:', err);
      res.status(500).json({ error: 'Failed to update GPS provider.' });
    }
  }
);

// Real External GPS Hardware Ingestion Webhook (for real manufacturer APIs)
app.post('/api/gps/ingest', async (req, res) => {
  try {
    const secret = String(req.headers['x-gps-webhook-secret'] || '');
    if (!secret) {
      return res.status(401).json({ error: 'Missing x-gps-webhook-secret header.' });
    }

    const providers = await db
      .select()
      .from(gpsProviders)
      .where(and(eq(gpsProviders.webhookSecret, secret), eq(gpsProviders.isActive, true)))
      .limit(1);

    if (providers.length === 0) {
      return res.status(403).json({ error: 'Invalid or inactive GPS provider secret.' });
    }

    const adapter = new StandardRestGpsAdapter();
    const packet = adapter.normalizePacket(req.body, providers[0].isDemoMode);
    if (!packet) {
      return res.status(400).json({ error: 'Invalid telemetry payload. Requires imei, latitude, longitude.' });
    }

    const result = await processTelemetryPacket(packet);
    await db
      .update(gpsProviders)
      .set({ lastSyncAt: new Date() })
      .where(eq(gpsProviders.id, providers[0].id));

    res.json(result);
  } catch (err) {
    console.error('GPS ingest error:', err);
    res.status(500).json({ error: 'Ingestion failed.' });
  }
});

// ============================================================================
// ALERTS, PAYMENTS, SUBSCRIPTIONS, REPORTS & AUDIT LOGS
// ============================================================================

app.get('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let allAlerts = await db.select().from(alerts).orderBy(desc(alerts.createdAt)).limit(100);
    if (user.roleName === 'customer') {
      allAlerts = allAlerts.filter((a) => Boolean(user.customerId) && a.customerId === user.customerId);
    } else if (user.roleName === 'dealer') {
      const myVeh = user.dealerId
        ? await db.select().from(vehicles).where(eq(vehicles.dealerId, user.dealerId))
        : [];
      const ids = new Set(myVeh.map((v) => v.id));
      allAlerts = allAlerts.filter((a) => a.vehicleId && ids.has(a.vehicleId));
    }
    res.json(allAlerts);
  } catch (err) {
    console.error('List alerts error:', err);
    res.status(500).json({ error: 'Unable to load alerts.' });
  }
});

app.patch('/api/alerts/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const alertId = Number(req.params.id);
    const existing = await db.select().from(alerts).where(eq(alerts.id, alertId)).limit(1);
    if (existing.length === 0) return res.status(404).json({ error: 'Alert not found.' });

    if (user.roleName === 'customer' && (!user.customerId || existing[0].customerId !== user.customerId)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (user.roleName === 'dealer') {
      if (!user.dealerId || !existing[0].vehicleId) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      const veh = await db.select().from(vehicles).where(eq(vehicles.id, existing[0].vehicleId)).limit(1);
      if (veh.length === 0 || veh[0].dealerId !== user.dealerId) {
        return res.status(403).json({ error: 'Access denied.' });
      }
    }

    const [updated] = await db
      .update(alerts)
      .set({ isRead: true })
      .where(eq(alerts.id, alertId))
      .returning();
    res.json(updated);
  } catch (err) {
    console.error('Mark alert read error:', err);
    res.status(500).json({ error: 'Failed to update alert.' });
  }
});

app.post('/api/alerts/run-expiry-check', requireAuth, requireRoles('super_admin', 'admin'), async (_req, res) => {
  try {
    const summary = await syncExpiryAndGenerateAlerts();
    res.json(summary);
  } catch (err) {
    console.error('Expiry check error:', err);
    res.status(500).json({ error: 'Failed to run expiry check.' });
  }
});

app.get('/api/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const [allPayments, allCustomers, allVehicles] = await Promise.all([
      db.select().from(payments).orderBy(desc(payments.paidAt)),
      db.select().from(customers),
      db.select().from(vehicles),
    ]);
    let rows = allPayments;
    if (user.roleName === 'dealer') {
      rows = rows.filter((p) => Boolean(user.dealerId) && p.dealerId === user.dealerId);
    } else if (user.roleName === 'customer') {
      rows = rows.filter((p) => Boolean(user.customerId) && p.customerId === user.customerId);
    }

    const custMap = new Map(allCustomers.map((c) => [c.id, c]));
    const vehMap = new Map(allVehicles.map((v) => [v.id, v]));

    const enriched = rows.map((p) => ({
      ...p,
      customer: custMap.get(p.customerId) || null,
      vehicle: p.vehicleId ? vehMap.get(p.vehicleId) || null : null,
    }));

    res.json(enriched);
  } catch (err) {
    console.error('List payments error:', err);
    res.status(500).json({ error: 'Unable to load payment records.' });
  }
});

app.post(
  '/api/payments',
  requireAuth,
  requireRoles('super_admin', 'admin', 'dealer'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const { customerId, vehicleId, amount, paymentMode, transactionRef, purpose, paymentStatus } = req.body;
      const baseAmount = Number(amount);
      if (!customerId || !Number.isFinite(baseAmount) || baseAmount <= 0 || !paymentMode || !purpose) {
        return res.status(400).json({ error: 'Customer, positive base amount, payment mode, and purpose are required.' });
      }

      const custRows = await db.select().from(customers).where(eq(customers.id, Number(customerId))).limit(1);
      if (custRows.length === 0) {
        return res.status(404).json({ error: 'Selected customer was not found.' });
      }
      if (user.roleName === 'dealer' && custRows[0].dealerId !== user.dealerId) {
        return res.status(403).json({ error: 'Dealers can only generate invoices for their own customers.' });
      }

      let linkedVehicle = null;
      if (vehicleId) {
        const vehRows = await db.select().from(vehicles).where(eq(vehicles.id, Number(vehicleId))).limit(1);
        if (vehRows.length > 0) {
          if (user.roleName === 'dealer' && vehRows[0].dealerId !== user.dealerId) {
            return res.status(403).json({ error: 'Access denied for selected vehicle.' });
          }
          linkedVehicle = vehRows[0];
        }
      }

      const gstAmount = Number((baseAmount * 0.18).toFixed(2));
      const totalAmount = Number((baseAmount + gstAmount).toFixed(2));
      const invoiceNumber = `INV-DTS-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
      const safeStatus = paymentStatus === 'pending' ? 'pending' : 'paid';
      const resolvedRef =
        transactionRef && String(transactionRef).trim()
          ? String(transactionRef).trim()
          : `UTR-${Date.now().toString().slice(-8)}`;

      const [created] = await db
        .insert(payments)
        .values({
          customerId: custRows[0].id,
          dealerId: user.roleName === 'dealer' ? user.dealerId : custRows[0].dealerId,
          vehicleId: linkedVehicle ? linkedVehicle.id : null,
          invoiceNumber,
          amount: baseAmount.toFixed(2),
          gstAmount: gstAmount.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          paymentMode: String(paymentMode).trim(),
          transactionRef: resolvedRef,
          paymentStatus: safeStatus,
          purpose: String(purpose).trim(),
        })
        .returning();

      await recordAuditLog(user, 'GENERATE_INVOICE', 'payment', created.id, `Generated invoice ${created.invoiceNumber} (INR ${created.totalAmount})`);
      res.status(201).json({
        ...created,
        customer: custRows[0],
        vehicle: linkedVehicle,
      });
    } catch (err) {
      console.error('Create payment error:', err);
      res.status(500).json({ error: 'Failed to generate invoice.' });
    }
  }
);

app.get('/api/subscriptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let rows = await db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt));
    if (user.roleName === 'customer') {
      rows = rows.filter((s) => Boolean(user.customerId) && s.customerId === user.customerId);
    } else if (user.roleName === 'dealer') {
      const myVeh = user.dealerId
        ? await db.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.dealerId, user.dealerId))
        : [];
      const vehIds = new Set(myVeh.map((v) => v.id));
      rows = rows.filter((s) => vehIds.has(s.vehicleId));
    }
    res.json(rows);
  } catch (err) {
    console.error('List subscriptions error:', err);
    res.status(500).json({ error: 'Unable to load subscriptions.' });
  }
});

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

app.get('/api/reports/:type', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const type = String(req.params.type);
    const searchQuery = String(req.query.q || '').trim().toLowerCase();
    await syncExpiryAndGenerateAlerts();

    const [
      allCust,
      allVeh,
      allDev,
      allDealers,
      allCerts,
      allPayments,
      allCoins,
      allTracking,
      allGeofences,
      allMapLogs,
      allCommands,
      allSubEvents,
      allAlerts,
      allAuditLogs,
    ] = await Promise.all([
      db.select().from(customers),
      db.select().from(vehicles),
      db.select().from(gpsDevices),
      db.select().from(dealers),
      db.select().from(certificates),
      db.select().from(payments),
      db.select().from(trackingCoins).orderBy(desc(trackingCoins.createdAt)),
      db.select().from(gpsTrackingData).orderBy(gpsTrackingData.recordedAt),
      db.select().from(geofences),
      db.select().from(googleMapApiLogs).orderBy(desc(googleMapApiLogs.createdAt)),
      db.select().from(deviceCommands).orderBy(desc(deviceCommands.sentAt)),
      db.select().from(subscriptionEvents).orderBy(desc(subscriptionEvents.createdAt)),
      db.select().from(alerts).orderBy(desc(alerts.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100),
    ]);

    const scopeFilter = <T extends { dealerId?: number | null; customerId?: number | null }>(items: T[]) => {
      if (user.roleName === 'dealer') return items.filter((i) => Boolean(user.dealerId) && i.dealerId === user.dealerId);
      if (user.roleName === 'customer') return items.filter((i) => Boolean(user.customerId) && i.customerId === user.customerId);
      return items;
    };

    const scopedVehicles = scopeFilter(allVeh);
    const scopedVehIds = new Set(scopedVehicles.map((v) => v.id));
    const scopedCustIds = new Set(scopeFilter(allCust).map((c) => c.id));

    const findCustomer = (id: number | null | undefined) => allCust.find((c) => c.id === id);
    const findVehicle = (id: number | null | undefined) => allVeh.find((v) => v.id === id);
    const findDevice = (id: number | null | undefined) => allDev.find((d) => d.id === id);
    const findDealer = (id: number | null | undefined) => allDealers.find((d) => d.id === id);

    const applySearch = (rows: Array<Record<string, unknown>>) => {
      if (!searchQuery) return rows;
      return rows.filter((row) =>
        Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(searchQuery))
      );
    };

    const trackingByVehicle: Record<number, typeof allTracking> = {};
    for (const pt of allTracking) {
      if (!scopedVehIds.has(pt.vehicleId)) continue;
      if (!trackingByVehicle[pt.vehicleId]) trackingByVehicle[pt.vehicleId] = [];
      trackingByVehicle[pt.vehicleId].push(pt);
    }

    let reportRows: Array<Record<string, unknown>> = [];

    switch (type) {
      case 'customers':
        reportRows = scopeFilter(allCust);
        break;
      case 'vehicles':
        reportRows = scopedVehicles;
        break;
      case 'devices':
        reportRows = scopeFilter(allDev);
        break;
      case 'dealers':
        if (user.roleName !== 'super_admin' && user.roleName !== 'admin') {
          return res.status(403).json({ error: 'Dealer report is restricted to Admin & Super Admin.' });
        }
        reportRows = allDealers;
        break;
      case 'certificates':
        reportRows = scopeFilter(allCerts).map((c) => ({
          certificateNumber: c.certificateNumber,
          customer: findCustomer(c.customerId)?.companyName ?? '',
          vehicleReg: findVehicle(c.vehicleId)?.registrationNumber ?? '',
          imei: findDevice(c.deviceId)?.imei ?? '',
          installationDate: c.installationDate,
          validFromDate: c.validFromDate,
          validTillDate: c.validTillDate,
          status: c.status,
          rtoCode: c.rtoCode,
        }));
        break;
      case 'expiry':
        reportRows = scopeFilter(allCerts)
          .map((c) => {
            const { status, daysLeft } = computeCertificateStatus(c.validTillDate);
            return {
              certificateNumber: c.certificateNumber,
              vehicleReg: findVehicle(c.vehicleId)?.registrationNumber ?? '',
              customer: findCustomer(c.customerId)?.companyName ?? '',
              mobile: findCustomer(c.customerId)?.mobile ?? '',
              validTillDate: c.validTillDate,
              daysLeft,
              status,
            };
          })
          .sort((a, b) => a.daysLeft - b.daysLeft);
        break;
      case 'revenue':
        reportRows = scopeFilter(allPayments).map((p) => ({
          invoiceNumber: p.invoiceNumber,
          customer: findCustomer(p.customerId)?.companyName ?? '',
          purpose: p.purpose,
          paymentMode: p.paymentMode,
          amount: p.amount,
          gstAmount: p.gstAmount,
          totalAmount: p.totalAmount,
          paymentStatus: p.paymentStatus,
          paidAt: p.paidAt,
        }));
        break;

      // ---- Coin Reports ----
      case 'coin_attachment':
        reportRows = scopeFilter(allCoins)
          .filter((c) => c.vehicleId !== null && c.status !== 'detached')
          .map((c) => ({
            coinCode: c.coinCode,
            coinType: c.coinType,
            vehicleReg: findVehicle(c.vehicleId)?.registrationNumber ?? '—',
            imei: findDevice(c.deviceId)?.imei ?? '—',
            customer: findCustomer(c.customerId)?.companyName ?? '—',
            dealer: findDealer(c.dealerId)?.companyName ?? 'Direct HQ',
            attachedAt: c.attachedAt ?? '—',
            expiryDate: c.expiryDate,
            status: c.status.toUpperCase(),
          }));
        break;
      case 'coin_distribution':
        reportRows = scopeFilter(allCoins).map((c) => ({
          coinCode: c.coinCode,
          coinType: c.coinType,
          dealer: findDealer(c.dealerId)?.companyName ?? 'Direct HQ',
          customer: findCustomer(c.customerId)?.companyName ?? 'Unassigned Stock',
          vehicleReg: findVehicle(c.vehicleId)?.registrationNumber ?? 'In Pool',
          status: c.status.toUpperCase(),
          expiryDate: c.expiryDate,
          remarks: c.remarks ?? '—',
        }));
        break;
      case 'detached_coins':
        reportRows = scopeFilter(allCoins)
          .filter((c) => c.status === 'detached' || c.detachedAt !== null)
          .map((c) => ({
            coinCode: c.coinCode,
            coinType: c.coinType,
            customer: findCustomer(c.customerId)?.companyName ?? '—',
            dealer: findDealer(c.dealerId)?.companyName ?? 'Direct HQ',
            detachedAt: c.detachedAt ?? '—',
            reason: c.detachedReason ?? 'Reallocated',
            expiryDate: c.expiryDate,
          }));
        break;
      case 'expiring_coin':
        reportRows = scopeFilter(allCoins)
          .map((c) => {
            const { daysLeft } = computeCertificateStatus(c.expiryDate);
            return {
              coinCode: c.coinCode,
              coinType: c.coinType,
              vehicleReg: findVehicle(c.vehicleId)?.registrationNumber ?? 'Unattached',
              customer: findCustomer(c.customerId)?.companyName ?? '—',
              dealer: findDealer(c.dealerId)?.companyName ?? 'Direct HQ',
              expiryDate: c.expiryDate,
              daysLeft,
              coinStatus: daysLeft < 0 ? 'EXPIRED' : daysLeft <= 30 ? 'EXPIRING SOON' : 'ACTIVE',
            };
          })
          .filter((c) => c.daysLeft <= 45)
          .sort((a, b) => a.daysLeft - b.daysLeft);
        break;

      // ---- Telematics, Distance, Trip, Travel & Stoppage Reports ----
      case 'distance':
        reportRows = scopedVehicles.map((v) => {
          const pts = trackingByVehicle[v.id] || [];
          let distKm = 0;
          let maxSpd = 0;
          for (let i = 1; i < pts.length; i++) {
            distKm += haversineKm(pts[i - 1].latitude, pts[i - 1].longitude, pts[i].latitude, pts[i].longitude);
          }
          for (const p of pts) {
            if (p.speed > maxSpd) maxSpd = p.speed;
          }
          const latest = pts[pts.length - 1];
          return {
            vehicleReg: v.registrationNumber,
            vehicleType: v.vehicleType,
            customer: findCustomer(v.customerId)?.companyName ?? '',
            gpsPings: pts.length,
            distanceKm: Number(distKm.toFixed(2)),
            maxSpeedKmh: Math.round(maxSpd),
            lastLocation: latest?.locationName ?? 'No Telemetry',
            lastUpdated: latest?.recordedAt ? new Date(latest.recordedAt).toLocaleString('en-IN') : '—',
          };
        });
        break;
      case 'trip':
        reportRows = scopedVehicles.map((v) => {
          const pts = trackingByVehicle[v.id] || [];
          const first = pts[0];
          const last = pts[pts.length - 1];
          let distKm = 0;
          let speedSum = 0;
          let maxSpd = 0;
          for (let i = 0; i < pts.length; i++) {
            speedSum += pts[i].speed;
            if (pts[i].speed > maxSpd) maxSpd = pts[i].speed;
            if (i > 0) {
              distKm += haversineKm(pts[i - 1].latitude, pts[i - 1].longitude, pts[i].latitude, pts[i].longitude);
            }
          }
          const avgSpd = pts.length > 0 ? Math.round(speedSum / pts.length) : 0;
          const durationMin =
            first && last
              ? Math.max(1, Math.round((new Date(last.recordedAt).getTime() - new Date(first.recordedAt).getTime()) / 60000))
              : 0;
          return {
            vehicleReg: v.registrationNumber,
            origin: first?.locationName ?? '—',
            destination: last?.locationName ?? '—',
            startTime: first?.recordedAt ? new Date(first.recordedAt).toLocaleString('en-IN') : '—',
            endTime: last?.recordedAt ? new Date(last.recordedAt).toLocaleString('en-IN') : '—',
            durationMin,
            distanceKm: Number(distKm.toFixed(2)),
            avgSpeedKmh: avgSpd,
            maxSpeedKmh: Math.round(maxSpd),
          };
        });
        break;
      case 'travel_summary':
        reportRows = scopedVehicles.map((v) => {
          const pts = trackingByVehicle[v.id] || [];
          let distKm = 0;
          let movingCount = 0;
          let idleCount = 0;
          let maxSpd = 0;
          for (let i = 0; i < pts.length; i++) {
            if (pts[i].speed > 3) movingCount++;
            else idleCount++;
            if (pts[i].speed > maxSpd) maxSpd = pts[i].speed;
            if (i > 0) {
              distKm += haversineKm(pts[i - 1].latitude, pts[i - 1].longitude, pts[i].latitude, pts[i].longitude);
            }
          }
          const overspeedAlerts = allAlerts.filter((a) => a.vehicleId === v.id && a.alertType === 'OVERSPEED').length;
          return {
            vehicleReg: v.registrationNumber,
            customer: findCustomer(v.customerId)?.companyName ?? '',
            distanceKm: Number(distKm.toFixed(2)),
            runningMinutes: movingCount * 15,
            stoppageMinutes: idleCount * 15,
            maxSpeedKmh: Math.round(maxSpd),
            overspeedEvents: overspeedAlerts,
          };
        });
        break;
      case 'stoppage_summary':
        reportRows = scopedVehicles.map((v) => {
          const pts = trackingByVehicle[v.id] || [];
          const stoppedPts = pts.filter((p) => p.speed <= 3);
          const lastStop = stoppedPts[stoppedPts.length - 1] ?? pts[pts.length - 1];
          return {
            vehicleReg: v.registrationNumber,
            customer: findCustomer(v.customerId)?.companyName ?? '',
            stopCount: stoppedPts.length,
            totalStoppageMin: stoppedPts.length * 15,
            lastStopLocation: lastStop?.locationName ?? '—',
            ignitionAtStop: lastStop ? (lastStop.ignitionOn ? 'IDLE (IGN ON)' : 'PARKED (IGN OFF)') : '—',
            lastRecordedAt: lastStop?.recordedAt ? new Date(lastStop.recordedAt).toLocaleString('en-IN') : '—',
          };
        });
        break;
      case 'status':
        reportRows = scopedVehicles.map((v) => {
          const pts = trackingByVehicle[v.id] || [];
          const latest = pts[pts.length - 1];
          const dev = allDev.find((d) => d.vehicleId === v.id);
          const liveState = !latest
            ? 'NO SIGNAL'
            : latest.speed > 5
            ? 'RUNNING'
            : latest.ignitionOn
            ? 'IDLE'
            : 'STOPPED';
          return {
            vehicleReg: v.registrationNumber,
            imei: dev?.imei ?? 'Unmapped',
            liveState,
            speedKmh: latest ? Math.round(latest.speed) : 0,
            ignition: latest?.ignitionOn ? 'ON' : 'OFF',
            batteryV: latest?.batteryVoltage ?? 0,
            location: latest?.locationName ?? '—',
            lastPing: latest?.recordedAt ? new Date(latest.recordedAt).toLocaleString('en-IN') : '—',
          };
        });
        break;
      case 'sensor':
        reportRows = scopedVehicles.map((v) => {
          const pts = trackingByVehicle[v.id] || [];
          const latest = pts[pts.length - 1];
          const dev = allDev.find((d) => d.vehicleId === v.id);
          const panicCount = allAlerts.filter((a) => a.vehicleId === v.id && a.alertType === 'PANIC_SOS').length;
          return {
            vehicleReg: v.registrationNumber,
            imei: dev?.imei ?? 'Unmapped',
            ignitionSensor: latest?.ignitionOn ? 'ON' : 'OFF',
            batteryVoltage: latest ? `${latest.batteryVoltage.toFixed(1)} V` : '—',
            gpsSatellites: latest?.satelliteCount ?? 0,
            sosPanicStatus: panicCount > 0 ? `TRIGGERED (${panicCount})` : 'NORMAL',
            speedSensor: latest ? `${Math.round(latest.speed)} km/h` : '0 km/h',
            tamperAlert: 'NORMAL',
          };
        });
        break;
      case 'geofence':
        reportRows = allGeofences
          .filter((g) => (g.vehicleId && scopedVehIds.has(g.vehicleId)) || (g.customerId && scopedCustIds.has(g.customerId)))
          .map((g) => {
            const veh = findVehicle(g.vehicleId);
            const pts = g.vehicleId ? trackingByVehicle[g.vehicleId] || [] : [];
            const latest = pts[pts.length - 1];
            const distMeters = latest
              ? haversineKm(latest.latitude, latest.longitude, g.centerLat, g.centerLng) * 1000
              : null;
            const zoneState =
              distMeters === null ? 'UNKNOWN' : distMeters <= g.radiusMeters ? 'INSIDE ZONE' : 'OUTSIDE ZONE';
            return {
              geofenceName: g.name,
              vehicleReg: veh?.registrationNumber ?? 'Fleet Wide',
              customer: findCustomer(g.customerId)?.companyName ?? '—',
              radiusMeters: g.radiusMeters,
              zoneStatus: zoneState,
              breachAlerts: allAlerts.filter((a) => a.vehicleId === g.vehicleId && a.alertType === 'GEOFENCE_EXIT').length,
              active: g.isActive ? 'ENABLED' : 'DISABLED',
            };
          });
        break;
      case 'google_map_api':
        reportRows = allMapLogs
          .filter(
            (m) =>
              user.roleName === 'super_admin' ||
              user.roleName === 'admin' ||
              (m.vehicleId !== null && scopedVehIds.has(m.vehicleId))
          )
          .map((m) => ({
            apiService: m.apiService,
            endpointTag: m.endpointTag,
            vehicleReg: findVehicle(m.vehicleId)?.registrationNumber ?? 'Map Viewport',
            requestCount: m.requestCount,
            httpStatus: m.statusCode,
            avgLatencyMs: m.latencyMs,
            recordedDate: m.recordedDate,
          }));
        break;
      case 'register_mobile':
        reportRows = scopedVehicles.map((v) => {
          const cust = findCustomer(v.customerId);
          const dev = allDev.find((d) => d.vehicleId === v.id);
          return {
            vehicleReg: v.registrationNumber,
            ownerName: v.ownerName,
            companyName: cust?.companyName ?? '—',
            primaryMobile: cust?.mobile ?? '—',
            alternateMobile: cust?.alternateNumber ?? '—',
            deviceSimNumber: dev?.simNumber ?? '—',
            simProvider: dev?.simProvider ?? '—',
            cityState: cust ? `${cust.city}, ${cust.state}` : v.state,
          };
        });
        break;
      case 'send_command':
        reportRows = scopeFilter(allCommands).map((cmd) => ({
          vehicleReg: findVehicle(cmd.vehicleId)?.registrationNumber ?? '—',
          imei: findDevice(cmd.deviceId)?.imei ?? '—',
          commandType: cmd.commandType,
          commandPayload: cmd.commandPayload,
          channel: cmd.channel,
          deliveryStatus: cmd.deliveryStatus.toUpperCase(),
          response: cmd.responseText ?? '—',
          sentBy: cmd.sentByEmail,
          sentAt: new Date(cmd.sentAt).toLocaleString('en-IN'),
        }));
        break;
      case 'subscription_changed':
        reportRows = scopeFilter(allSubEvents)
          .filter((e) => e.eventType === 'CHANGED' || e.eventType === 'RENEWED')
          .map((e) => ({
            vehicleReg: findVehicle(e.vehicleId)?.registrationNumber ?? '—',
            customer: findCustomer(e.customerId)?.companyName ?? '—',
            eventType: e.eventType,
            previousPlan: e.previousPlan,
            newPlan: e.newPlan,
            oldEndDate: e.oldEndDate,
            newEndDate: e.newEndDate,
            changedBy: e.changedByEmail,
            remarks: e.remarks ?? '—',
          }));
        break;
      case 'subscription_expired':
        reportRows = scopeFilter(allSubEvents)
          .filter((e) => e.eventType === 'EXPIRED')
          .map((e) => ({
            vehicleReg: findVehicle(e.vehicleId)?.registrationNumber ?? '—',
            customer: findCustomer(e.customerId)?.companyName ?? '—',
            mobile: findCustomer(e.customerId)?.mobile ?? '—',
            previousPlan: e.previousPlan,
            expiredOn: e.newEndDate,
            remarks: e.remarks ?? 'Renewal pending',
          }));
        break;
      case 'vehicle_log': {
        const logEntries: Array<Record<string, unknown>> = [];
        for (const a of allAlerts) {
          if (a.vehicleId && !scopedVehIds.has(a.vehicleId)) continue;
          logEntries.push({
            timestamp: new Date(a.createdAt).toLocaleString('en-IN'),
            vehicleReg: findVehicle(a.vehicleId)?.registrationNumber ?? 'Account Wide',
            source: 'ALERT',
            eventType: a.alertType,
            details: a.message,
          });
        }
        for (const cmd of scopeFilter(allCommands)) {
          logEntries.push({
            timestamp: new Date(cmd.sentAt).toLocaleString('en-IN'),
            vehicleReg: findVehicle(cmd.vehicleId)?.registrationNumber ?? '—',
            source: 'COMMAND',
            eventType: cmd.commandType,
            details: `${cmd.channel}: ${cmd.commandPayload} (${cmd.deliveryStatus})`,
          });
        }
        if (user.roleName === 'super_admin' || user.roleName === 'admin') {
          for (const au of allAuditLogs.slice(0, 20)) {
            logEntries.push({
              timestamp: new Date(au.createdAt).toLocaleString('en-IN'),
              vehicleReg: au.entityType === 'vehicle' ? `#${au.entityId}` : au.entityType.toUpperCase(),
              source: 'AUDIT',
              eventType: au.action,
              details: au.details,
            });
          }
        }
        reportRows = logEntries;
        break;
      }

      default:
        return res.status(400).json({ error: 'Unknown report type.' });
    }

    return res.json(applySearch(reportRows));
  } catch (err) {
    console.error('Report error:', err);
    res.status(500).json({ error: 'Failed to generate report.' });
  }
});

// ============================================================================
// USERS, ROLES, INQUIRIES & AUDIT LOGS (Super Admin / Admin)
// ============================================================================

app.get('/api/users', requireAuth, requireRoles('super_admin', 'admin'), async (_req, res) => {
  try {
    const rows = await db.select().from(users).orderBy(desc(users.createdAt));
    res.json(rows.map(sanitizeUser));
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Unable to load users.' });
  }
});

app.post('/api/users', requireAuth, requireRoles('super_admin'), async (req: AuthRequest, res) => {
  try {
    const { email, password, fullName, mobile, roleName, dealerId, customerId } = req.body;
    if (!email || !password || !fullName || !roleName) {
      return res.status(400).json({ error: 'Email, password, full name, and role are required.' });
    }
    const roleRows = await db.select().from(roles).where(eq(roles.name, String(roleName))).limit(1);
    if (roleRows.length === 0) return res.status(400).json({ error: 'Invalid role.' });

    const passwordHash = await bcrypt.hash(String(password), 12);
    const [created] = await db
      .insert(users)
      .values({
        email: String(email).trim().toLowerCase(),
        passwordHash,
        fullName: String(fullName).trim(),
        mobile: mobile ? String(mobile).trim() : null,
        roleId: roleRows[0].id,
        roleName: String(roleName),
        dealerId: dealerId ? Number(dealerId) : null,
        customerId: customerId ? Number(customerId) : null,
        isActive: true,
      })
      .returning();

    await recordAuditLog(req.authUser!, 'CREATE_USER', 'user', created.id, `Created ${created.roleName} user ${created.email}`);
    res.status(201).json(sanitizeUser(created));
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create user.' });
  }
});

app.get('/api/audit-logs', requireAuth, requireRoles('super_admin', 'admin'), async (_req, res) => {
  try {
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    res.json(rows);
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

app.get('/api/inquiries', requireAuth, requireRoles('super_admin', 'admin'), async (_req, res) => {
  try {
    const rows = await db.select().from(contactInquiries).orderBy(desc(contactInquiries.createdAt));
    res.json(rows);
  } catch (err) {
    console.error('Inquiries error:', err);
    res.status(500).json({ error: 'Unable to load contact inquiries.' });
  }
});

// ============================================================================
// SERVER STARTUP (Vite dev middleware or Production Static Dist)
// ============================================================================

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const code = result.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll('await wsTransport.disconnect();', 'return;')
          .replaceAll('wsTransport.send(data);', 'return Promise.resolve();');
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        return res.send(code);
      } catch (err) {
        return next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DriveTrack Solutions server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

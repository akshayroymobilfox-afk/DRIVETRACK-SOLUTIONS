import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { alerts, certificates, gpsDevices, subscriptions } from '../db/schema.ts';

export type CertificateStatus = 'ACTIVE' | 'EXPIRING SOON' | 'EXPIRED';

export function computeCertificateStatus(validTillDate: string): {
  status: CertificateStatus;
  daysLeft: number;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(validTillDate + 'T00:00:00');
  const diffMs = expiry.getTime() - today.getTime();
  const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return { status: 'EXPIRED', daysLeft };
  }
  if (daysLeft <= 30) {
    return { status: 'EXPIRING SOON', daysLeft };
  }
  return { status: 'ACTIVE', daysLeft };
}

export async function syncExpiryAndGenerateAlerts(): Promise<{
  updatedCertificates: number;
  createdAlerts: number;
}> {
  const allCerts = await db.select().from(certificates);
  let updatedCertificates = 0;
  let createdAlerts = 0;

  for (const cert of allCerts) {
    const { status, daysLeft } = computeCertificateStatus(cert.validTillDate);

    if (cert.status !== status) {
      await db
        .update(certificates)
        .set({ status, updatedAt: new Date() })
        .where(eq(certificates.id, cert.id));
      updatedCertificates++;
    }

    // Sync corresponding device validity status
    const deviceStatus = daysLeft < 0 ? 'expired' : 'active';
    await db
      .update(gpsDevices)
      .set({ status: deviceStatus })
      .where(eq(gpsDevices.id, cert.deviceId));

    // Sync subscription status if present
    const subStatus = daysLeft < 0 ? 'expired' : daysLeft <= 30 ? 'expiring_soon' : 'active';
    await db
      .update(subscriptions)
      .set({ status: subStatus })
      .where(eq(subscriptions.deviceId, cert.deviceId));

    // Milestone alerts: 30 days, 15 days, 7 days, Expiry date (<= 0)
    let milestoneType: string | null = null;
    let severity: 'critical' | 'warning' | 'info' = 'warning';
    let message = '';

    if (daysLeft <= 0) {
      milestoneType = 'EXPIRED';
      severity = 'critical';
      message = `Fitment Certificate ${cert.certificateNumber} has EXPIRED (${cert.validTillDate}). Immediate GPS renewal required.`;
    } else if (daysLeft <= 7) {
      milestoneType = 'EXPIRY_7_DAYS';
      severity = 'critical';
      message = `Urgent: Certificate ${cert.certificateNumber} expires in ${daysLeft} day(s) on ${cert.validTillDate}.`;
    } else if (daysLeft <= 15) {
      milestoneType = 'EXPIRY_15_DAYS';
      severity = 'warning';
      message = `Reminder: Certificate ${cert.certificateNumber} expires in ${daysLeft} days (${cert.validTillDate}).`;
    } else if (daysLeft <= 30) {
      milestoneType = 'EXPIRY_30_DAYS';
      severity = 'info';
      message = `30-Day Notice: Certificate ${cert.certificateNumber} is due for renewal on ${cert.validTillDate}.`;
    }

    if (milestoneType) {
      const existing = await db
        .select()
        .from(alerts)
        .where(
          and(
            eq(alerts.certificateId, cert.id),
            eq(alerts.alertType, milestoneType)
          )
        )
        .limit(1);

      if (existing.length === 0) {
        await db.insert(alerts).values({
          vehicleId: cert.vehicleId,
          deviceId: cert.deviceId,
          customerId: cert.customerId,
          certificateId: cert.id,
          alertType: milestoneType,
          severity,
          message,
          isRead: false,
        });
        createdAlerts++;
      }
    }
  }

  return { updatedCertificates, createdAlerts };
}

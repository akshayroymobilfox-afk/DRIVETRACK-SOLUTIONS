import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { alerts, geofences, gpsDevices, gpsTrackingData, vehicles } from '../db/schema.ts';

export interface TelemetryPacket {
  imei: string;
  latitude: number;
  longitude: number;
  speed: number;
  heading: number;
  ignitionOn: boolean;
  batteryVoltage?: number;
  satelliteCount?: number;
  locationName?: string;
  panicTriggered?: boolean;
  isDemo: boolean;
}

export interface IGpsProviderAdapter {
  providerName: string;
  protocolType: string;
  normalizePacket(rawPayload: Record<string, unknown>, isDemo: boolean): TelemetryPacket | null;
}

export class StandardRestGpsAdapter implements IGpsProviderAdapter {
  providerName = 'DriveTrack Standard AIS-140 REST Adapter';
  protocolType = 'REST_API';

  normalizePacket(raw: Record<string, unknown>, isDemo: boolean): TelemetryPacket | null {
    const imei = String(raw.imei || raw.deviceId || '').trim();
    const latitude = Number(raw.latitude ?? raw.lat);
    const longitude = Number(raw.longitude ?? raw.lng ?? raw.lon);
    if (!imei || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null;
    }
    return {
      imei,
      latitude,
      longitude,
      speed: Number(raw.speed ?? 0),
      heading: Number(raw.heading ?? raw.course ?? 0),
      ignitionOn: Boolean(raw.ignitionOn ?? raw.ignition ?? true),
      batteryVoltage: Number(raw.batteryVoltage ?? 24.1),
      satelliteCount: Number(raw.satelliteCount ?? 10),
      locationName: String(raw.locationName || raw.address || 'Highway Telemetry Point'),
      panicTriggered: Boolean(raw.panicTriggered ?? raw.sos ?? false),
      isDemo,
    };
  }
}

export function validateExternalProviderUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    // Block loopback, link-local metadata, and RFC1918 private networks (SSRF protection)
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function processTelemetryPacket(packet: TelemetryPacket): Promise<{
  recorded: boolean;
  alertsTriggered: string[];
}> {
  const deviceRows = await db
    .select()
    .from(gpsDevices)
    .where(eq(gpsDevices.imei, packet.imei))
    .limit(1);

  if (deviceRows.length === 0) {
    return { recorded: false, alertsTriggered: [] };
  }

  const device = deviceRows[0];
  if (!device.vehicleId) {
    return { recorded: false, alertsTriggered: [] };
  }

  const vehicleRows = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.id, device.vehicleId))
    .limit(1);
  if (vehicleRows.length === 0) {
    return { recorded: false, alertsTriggered: [] };
  }
  const vehicle = vehicleRows[0];

  await db.insert(gpsTrackingData).values({
    deviceId: device.id,
    vehicleId: vehicle.id,
    latitude: packet.latitude,
    longitude: packet.longitude,
    speed: packet.speed,
    heading: packet.heading,
    ignitionOn: packet.ignitionOn,
    batteryVoltage: packet.batteryVoltage ?? 24.2,
    satelliteCount: packet.satelliteCount ?? 11,
    locationName: packet.locationName || 'Indian National Highway',
    isDemo: packet.isDemo,
    recordedAt: new Date(),
  });

  const alertsTriggered: string[] = [];

  if (packet.panicTriggered) {
    await db.insert(alerts).values({
      vehicleId: vehicle.id,
      deviceId: device.id,
      customerId: vehicle.customerId,
      alertType: 'PANIC_SOS',
      severity: 'critical',
      message: `AIS-140 SOS Panic Button triggered on ${vehicle.registrationNumber} near ${packet.locationName || 'Unknown Location'}${packet.isDemo ? ' [DEMO]' : ''}.`,
      latitude: packet.latitude,
      longitude: packet.longitude,
    });
    alertsTriggered.push('PANIC_SOS');
  }

  if (packet.speed > 80) {
    await db.insert(alerts).values({
      vehicleId: vehicle.id,
      deviceId: device.id,
      customerId: vehicle.customerId,
      alertType: 'OVERSPEED',
      severity: 'warning',
      message: `Overspeed Alert: ${vehicle.registrationNumber} recorded ${Math.round(packet.speed)} km/h (limit 80 km/h)${packet.isDemo ? ' [DEMO]' : ''}.`,
      latitude: packet.latitude,
      longitude: packet.longitude,
    });
    alertsTriggered.push('OVERSPEED');
  }

  const activeFences = await db
    .select()
    .from(geofences)
    .where(eq(geofences.vehicleId, vehicle.id));

  for (const fence of activeFences) {
    if (!fence.isActive) continue;
    const distance = haversineMeters(
      packet.latitude,
      packet.longitude,
      fence.centerLat,
      fence.centerLng
    );
    if (distance > fence.radiusMeters) {
      await db.insert(alerts).values({
        vehicleId: vehicle.id,
        deviceId: device.id,
        customerId: vehicle.customerId,
        alertType: 'GEOFENCE_BREACH',
        severity: 'warning',
        message: `Geofence Exit: ${vehicle.registrationNumber} moved ${(distance / 1000).toFixed(1)} km outside "${fence.name}"${packet.isDemo ? ' [DEMO]' : ''}.`,
        latitude: packet.latitude,
        longitude: packet.longitude,
      });
      alertsTriggered.push('GEOFENCE_BREACH');
    }
  }

  return { recorded: true, alertsTriggered };
}

const CORRIDOR_WAYPOINTS: Record<
  string,
  { name: string; points: Array<{ lat: number; lng: number; label: string }> }
> = {
  'MH12TR4821': {
    name: 'Mumbai-Pune Expressway (NH-48)',
    points: [
      { lat: 18.5204, lng: 73.8567, label: 'Pune Wakad Toll Plaza, MH' },
      { lat: 18.7546, lng: 73.4062, label: 'Lonavala Ghat Corridor, MH-48' },
      { lat: 18.8825, lng: 73.1753, label: 'Khalapur Expressway Hub, MH' },
      { lat: 19.033, lng: 73.0297, label: 'Navi Mumbai Panvel Yard, MH' },
    ],
  },
  'MH14GP9012': {
    name: 'Nashik-Mumbai Freight Corridor (NH-160)',
    points: [
      { lat: 19.9975, lng: 73.7898, label: 'Nashik Ambad MIDC, MH' },
      { lat: 19.6836, lng: 73.473, label: 'Kasara Ghat Checkpost, MH' },
      { lat: 19.2183, lng: 73.0867, label: 'Bhiwandi Logistics Park, MH' },
    ],
  },
  'GJ05BX7741': {
    name: 'Surat-Ahmedabad Industrial Corridor (NH-48)',
    points: [
      { lat: 21.1702, lng: 72.8311, label: 'Surat Hazira Port Gate, GJ' },
      { lat: 21.7051, lng: 72.9959, label: 'Bharuch Narmada Bridge, GJ' },
      { lat: 22.3072, lng: 73.1812, label: 'Vadodara Expressway Bypass, GJ' },
      { lat: 23.0225, lng: 72.5714, label: 'Ahmedabad Narol Ring Road, GJ' },
    ],
  },
  'DL01GC3309': {
    name: 'Delhi-Jaipur Highway (NH-48)',
    points: [
      { lat: 28.4595, lng: 77.0266, label: 'Gurugram Hero Honda Chowk, HR' },
      { lat: 28.1987, lng: 76.6191, label: 'Bhiwadi Freight Terminal, RJ' },
      { lat: 27.6989, lng: 76.1856, label: 'Behror NH-48 Weighbridge, RJ' },
      { lat: 26.9124, lng: 75.7873, label: 'Jaipur Vishwakarma Industrial Area, RJ' },
    ],
  },
  'KA01AG5582': {
    name: 'Bengaluru-Chennai Corridor (NH-48)',
    points: [
      { lat: 12.9716, lng: 77.5946, label: 'Bengaluru Electronic City Toll, KA' },
      { lat: 12.7409, lng: 77.8253, label: 'Hosur SIPCOT Industrial Hub, TN' },
      { lat: 12.9165, lng: 79.1325, label: 'Vellore Highway Junction, TN' },
      { lat: 13.0827, lng: 80.2707, label: 'Chennai Sriperumbudur Depot, TN' },
    ],
  },
  'WB23HT1190': {
    name: 'Kolkata-Durgapur Golden Quadrilateral (NH-19)',
    points: [
      { lat: 22.5726, lng: 88.3639, label: 'Kolkata Dankuni Freight Terminal, WB' },
      { lat: 23.2324, lng: 87.8615, label: 'Bardhaman NH-19 Plaza, WB' },
      { lat: 23.5204, lng: 87.3119, label: 'Durgapur Steel Hub, WB' },
    ],
  },
};

export async function simulateDemoFleetTick(vehicleIds?: number[]): Promise<number> {
  const devices = await db.select().from(gpsDevices);
  const allVehicles = await db.select().from(vehicles);
  let updates = 0;

  for (const device of devices) {
    if (!device.vehicleId || !device.isDemo) continue;
    if (vehicleIds && vehicleIds.length > 0 && !vehicleIds.includes(device.vehicleId)) continue;

    const vehicle = allVehicles.find((v) => v.id === device.vehicleId);
    if (!vehicle) continue;

    const lastRows = await db
      .select()
      .from(gpsTrackingData)
      .where(eq(gpsTrackingData.vehicleId, vehicle.id))
      .orderBy(desc(gpsTrackingData.recordedAt))
      .limit(1);

    const corridor = CORRIDOR_WAYPOINTS[vehicle.registrationNumber];
    let nextLat = 19.076;
    let nextLng = 72.8777;
    let nextLabel = 'Mumbai Highway Corridor, MH';

    if (corridor && corridor.points.length > 0) {
      const prevLat = lastRows[0]?.latitude ?? corridor.points[0].lat;
      const idx = Math.floor((Date.now() / 12000 + vehicle.id) % corridor.points.length);
      const target = corridor.points[idx];
      nextLat = prevLat + (target.lat - prevLat) * 0.25 + (Math.random() - 0.5) * 0.004;
      const prevLng = lastRows[0]?.longitude ?? corridor.points[0].lng;
      nextLng = prevLng + (target.lng - prevLng) * 0.25 + (Math.random() - 0.5) * 0.004;
      nextLabel = target.label;
    } else if (lastRows[0]) {
      nextLat = lastRows[0].latitude + (Math.random() - 0.5) * 0.008;
      nextLng = lastRows[0].longitude + (Math.random() - 0.5) * 0.008;
      nextLabel = lastRows[0].locationName;
    }

    const ignitionOn = Math.random() > 0.12;
    const speed = ignitionOn ? Math.round(42 + Math.random() * 44) : 0;
    const heading = Math.round(Math.random() * 360);

    await processTelemetryPacket({
      imei: device.imei,
      latitude: Number(nextLat.toFixed(6)),
      longitude: Number(nextLng.toFixed(6)),
      speed,
      heading,
      ignitionOn,
      batteryVoltage: ignitionOn ? 24.4 : 23.8,
      satelliteCount: 10 + Math.floor(Math.random() * 4),
      locationName: nextLabel,
      isDemo: true,
    });
    updates++;
  }

  return updates;
}

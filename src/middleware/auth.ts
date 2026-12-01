import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import { db } from '../db/index.ts';
import { customers, roles, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_FALLBACK_SECRET;
}

export type UserRoleName = 'super_admin' | 'admin' | 'dealer' | 'customer';

export interface AuthUserContext {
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

export async function resolveUserTransportId(
  username: string | null | undefined,
  customerId: number | null | undefined,
  roleName: string
): Promise<string | null> {
  if (username) return username;
  if (customerId) {
    const cust = await db
      .select({ username: customers.username })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);
    if (cust[0]?.username) return cust[0].username;
    return `TRP-${String(customerId).padStart(4, '0')}`;
  }
  return roleName === 'customer' ? 'TRP-CLIENT' : null;
}

export interface AuthRequest extends Request {
  authUser?: AuthUserContext;
}

export function signSessionToken(user: AuthUserContext): string {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      roleName: user.roleName,
      dealerId: user.dealerId,
      customerId: user.customerId,
    },
    getJwtSecret(),
    { expiresIn: '12h' }
  );
}

export async function syncFirebaseUserToDb(
  uid: string,
  email: string,
  displayName?: string
): Promise<AuthUserContext> {
  const normalizedEmail = email.trim().toLowerCase();

  // Check if user already exists by uid or email
  const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existingByUid.length > 0) {
    const u = existingByUid[0];
    await db.update(users).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(users.id, u.id));
    const transportId = await resolveUserTransportId(u.username, u.customerId, u.roleName);
    return {
      id: u.id,
      uid: u.uid,
      username: u.username ?? null,
      transportId,
      email: u.email,
      fullName: u.fullName,
      roleName: u.roleName as UserRoleName,
      dealerId: u.dealerId,
      customerId: u.customerId,
    };
  }

  const existingByEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingByEmail.length > 0) {
    const u = existingByEmail[0];
    const [updated] = await db
      .update(users)
      .set({ uid, lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, u.id))
      .returning();
    const transportId = await resolveUserTransportId(updated.username, updated.customerId, updated.roleName);
    return {
      id: updated.id,
      uid: updated.uid,
      username: updated.username ?? null,
      transportId,
      email: updated.email,
      fullName: updated.fullName,
      roleName: updated.roleName as UserRoleName,
      dealerId: updated.dealerId,
      customerId: updated.customerId,
    };
  }

  // Determine initial role: if no super_admin exists yet, first Google user gets super_admin, otherwise customer
  const superAdmins = await db.select().from(users).where(eq(users.roleName, 'super_admin')).limit(1);
  const assignedRole: UserRoleName = superAdmins.length === 0 ? 'super_admin' : 'customer';

  const roleRows = await db.select().from(roles).where(eq(roles.name, assignedRole)).limit(1);
  const roleId = roleRows[0]?.id ?? null;

  const [upserted] = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      fullName: displayName || normalizedEmail.split('@')[0],
      roleId,
      roleName: assignedRole,
      isActive: true,
      lastLoginAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        uid,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning();

  const transportId = await resolveUserTransportId(upserted.username, upserted.customerId, upserted.roleName);
  return {
    id: upserted.id,
    uid: upserted.uid,
    username: upserted.username ?? null,
    transportId,
    email: upserted.email,
    fullName: upserted.fullName,
    roleName: upserted.roleName as UserRoleName,
    dealerId: upserted.dealerId,
    customerId: upserted.customerId,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Invalid authorization token.' });
  }

  // 1. Try local signed JWT first
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as {
      sub: string;
      email: string;
      roleName: UserRoleName;
    };
    const userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({ error: 'Invalid session token.' });
    }
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (rows.length === 0 || !rows[0].isActive) {
      return res.status(401).json({ error: 'Account inactive or not found.' });
    }
    const u = rows[0];
    const transportId = await resolveUserTransportId(u.username, u.customerId, u.roleName);
    req.authUser = {
      id: u.id,
      uid: u.uid,
      username: u.username ?? null,
      transportId,
      email: u.email,
      fullName: u.fullName,
      roleName: u.roleName as UserRoleName,
      dealerId: u.dealerId,
      customerId: u.customerId,
    };
    return next();
  } catch {
    // Fall through to Firebase ID Token verification
  }

  // 2. Verify Firebase ID Token
  try {
    const decodedFirebase = await adminAuth.verifyIdToken(token);
    if (!decodedFirebase.email) {
      return res.status(401).json({ error: 'Verified account must have an email address.' });
    }
    const synced = await syncFirebaseUserToDb(
      decodedFirebase.uid,
      decodedFirebase.email,
      decodedFirebase.name
    );
    req.authUser = synced;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or unauthorized. Please sign in again.' });
  }
};

export function requireRoles(...allowed: UserRoleName[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowed.includes(req.authUser.roleName)) {
      return res.status(403).json({ error: 'Access denied for your role.' });
    }
    return next();
  };
}

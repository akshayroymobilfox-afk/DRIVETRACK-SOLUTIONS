import { db } from '../db/index.ts';
import { auditLogs } from '../db/schema.ts';
import type { AuthUserContext } from '../middleware/auth.ts';

export async function recordAuditLog(
  user: AuthUserContext | { id?: number | null; email: string; roleName: string },
  action: string,
  entityType: string,
  entityId: string | number | null,
  details: string
): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      userId: user.id ?? null,
      userEmail: user.email,
      roleName: user.roleName,
      action,
      entityType,
      entityId: entityId !== null && entityId !== undefined ? String(entityId) : null,
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

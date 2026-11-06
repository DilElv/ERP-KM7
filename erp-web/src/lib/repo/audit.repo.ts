/**
 * Audit log aksi admin (tabel `audit_logs`) — PRD v2 §2.
 *
 * Penulisan audit tidak boleh menggagalkan aksi bisnis: semua error
 * ditelan dan dicatat ke console server.
 */

import { prisma } from '@/lib/prisma';

export interface AuditInput {
  action: string;
  entity: string;
  entityId?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  metadata?: unknown;
  ip?: string | null;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        actorId: input.actorId ?? null,
        actorName: input.actorName ?? null,
        actorRole: input.actorRole ?? null,
        metadata: (input.metadata ?? undefined) as never,
        ip: input.ip ?? null,
      },
    });
  } catch (err) {
    console.error('[audit] gagal mencatat log:', err);
  }
}

export interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorName: string | null;
  actorRole: string | null;
  metadata: unknown;
  ip: string | null;
  createdAt: string;
}

export async function listAudit(opts: { limit?: number; action?: string } = {}): Promise<AuditRow[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);

  const rows = await prisma.auditLog.findMany({
    where: opts.action ? { action: opts.action } : undefined,
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    entity: r.entity,
    entityId: r.entityId,
    actorName: r.actorName,
    actorRole: r.actorRole,
    metadata: r.metadata,
    ip: r.ip,
    createdAt: r.createdAt.toISOString(),
  }));
}

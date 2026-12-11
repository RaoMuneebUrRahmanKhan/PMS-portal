import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AuditEntryInput {
  organizationId: string;
  branchId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  previousValues?: Prisma.InputJsonValue | null;
  newValues?: Prisma.InputJsonValue | null;
  metadata?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export function extractRequestMeta(headers?: Headers | null): RequestMeta {
  if (!headers) return { ipAddress: null, userAgent: null };
  const forwarded = headers.get("x-forwarded-for");
  const realIp = headers.get("x-real-ip");
  const ipAddress = forwarded
    ? forwarded.split(",")[0]?.trim() || null
    : realIp || null;
  const userAgent = headers.get("user-agent")?.slice(0, 500) || null;
  return { ipAddress, userAgent };
}

export async function recordAuditLog(
  entry: AuditEntryInput,
  db: DbClient = prisma
) {
  return db.auditLog.create({
    data: {
      organizationId: entry.organizationId,
      branchId: entry.branchId ?? null,
      actorUserId: entry.actorUserId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary,
      previousValues: entry.previousValues ?? undefined,
      newValues: entry.newValues ?? undefined,
      metadata: entry.metadata ?? undefined,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
    },
  });
}

export async function nextSequenceCode(
  organizationId: string,
  key: string,
  fallbackPrefix: string,
  padding = 4,
  db: DbClient = prisma
): Promise<string> {
  const counter = await db.sequenceCounter.upsert({
    where: { organizationId_key: { organizationId, key } },
    update: { currentValue: { increment: 1 } },
    create: {
      organizationId,
      key,
      prefix: fallbackPrefix,
      currentValue: 1,
      padding,
    },
  });

  return `${counter.prefix}-${String(counter.currentValue).padStart(
    counter.padding,
    "0"
  )}`;
}

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { resolveScopedBranchIds, type AuthContext } from "@/lib/permissions";
import { escapeCsvCell } from "@/lib/utils";

export interface AuditLogFilters {
  search?: string;
  action?: string;
  entityType?: string;
  branchId?: string;
  page?: number;
  pageSize?: number;
}

function buildAuditWhere(
  ctx: AuthContext,
  filters: AuditLogFilters
): Prisma.AuditLogWhereInput {
  const scopedIds = resolveScopedBranchIds(
    ctx,
    filters.branchId && filters.branchId !== "ALL" ? filters.branchId : undefined
  );

  const where: Prisma.AuditLogWhereInput = {
    organizationId: ctx.organizationId,
  };

  if (scopedIds !== null) {
    where.branchId = { in: scopedIds };
  }

  if (filters.action && filters.action !== "ALL") {
    where.action = filters.action;
  }

  if (filters.entityType && filters.entityType !== "ALL") {
    where.entityType = filters.entityType;
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { summary: { contains: q, mode: "insensitive" } },
      { action: { contains: q, mode: "insensitive" } },
      { entityType: { contains: q, mode: "insensitive" } },
      { actor: { email: { contains: q, mode: "insensitive" } } },
      { actor: { firstName: { contains: q, mode: "insensitive" } } },
      { actor: { lastName: { contains: q, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function listAuditLogs(
  ctx: AuthContext,
  filters: AuditLogFilters = {}
) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 25));
  const where = buildAuditWhere(ctx, filters);

  const [total, items, actions, entityTypes] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actor: {
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        branch: {
          select: { id: true, code: true, name: true },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.findMany({
      where: { organizationId: ctx.organizationId },
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { organizationId: ctx.organizationId },
      distinct: ["entityType"],
      select: { entityType: true },
      orderBy: { entityType: "asc" },
    }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    availableActions: actions.map((a) => a.action),
    availableEntityTypes: entityTypes.map((e) => e.entityType),
  };
}

export async function listLoginHistory(
  ctx: AuthContext,
  filters: { search?: string; status?: "ALL" | "SUCCESS" | "FAILED"; limit?: number } = {}
) {
  const scopedIds = resolveScopedBranchIds(ctx);
  const where: Prisma.LoginHistoryWhereInput = {
    OR: [
      { organizationId: ctx.organizationId },
      ...(ctx.isSuperAdmin ? [{ organizationId: null }] : []),
    ],
  };

  if (scopedIds !== null) {
    where.user = {
      userBranches: {
        some: { branchId: { in: scopedIds }, isActive: true },
      },
    };
  }

  if (filters.status === "SUCCESS") where.success = true;
  if (filters.status === "FAILED") where.success = false;
  if (filters.search?.trim()) {
    where.email = { contains: filters.search.trim(), mode: "insensitive" };
  }

  return prisma.loginHistory.findMany({
    where,
    include: {
      user: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(100, filters.limit ?? 50),
  });
}

export async function exportAuditLogsCsv(
  ctx: AuthContext,
  filters: AuditLogFilters = {}
): Promise<string> {
  const where = buildAuditWhere(ctx, filters);
  const logs = await prisma.auditLog.findMany({
    where,
    include: {
      actor: { select: { employeeCode: true, email: true, firstName: true, lastName: true } },
      branch: { select: { code: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });

  const headers = [
    "Timestamp",
    "Action",
    "Entity Type",
    "Entity ID",
    "Summary",
    "Actor Name",
    "Actor Email",
    "Branch Code",
    "IP Address",
  ];

  const rows = logs.map((l) => [
    l.createdAt.toISOString(),
    l.action,
    l.entityType,
    l.entityId ?? "",
    l.summary,
    l.actor ? `${l.actor.firstName} ${l.actor.lastName}` : "System",
    l.actor?.email ?? "",
    l.branch?.code ?? "ORG",
    l.ipAddress ?? "",
  ]);

  return [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\n");
}

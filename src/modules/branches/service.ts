import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordAuditLog, type RequestMeta } from "@/lib/audit";
import {
  assertBranchAccess,
  resolveScopedBranchIds,
  type AuthContext,
} from "@/lib/permissions-core";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import type { CreateBranchInput, UpdateBranchInput } from "./schemas";

export interface BranchListFilters {
  search?: string;
  city?: string;
  status?: "ALL" | "ACTIVE" | "INACTIVE";
  type?: "ALL" | "MAIN" | "CLINIC" | "SATELLITE";
  respectActiveBranch?: boolean;
}

export async function listBranches(
  ctx: AuthContext,
  filters: BranchListFilters = {}
) {
  const scopedIds = filters.respectActiveBranch
    ? resolveScopedBranchIds(ctx)
    : ctx.allBranchesAccess || ctx.isSuperAdmin
      ? null
      : ctx.authorizedBranches.map((b) => b.id);

  const where: Prisma.BranchWhereInput = {
    organizationId: ctx.organizationId,
    ...(scopedIds !== null ? { id: { in: scopedIds } } : {}),
  };

  if (filters.status === "ACTIVE") where.isActive = true;
  if (filters.status === "INACTIVE") where.isActive = false;
  if (filters.type && filters.type !== "ALL") where.type = filters.type;
  if (filters.city && filters.city !== "ALL") {
    where.city = { equals: filters.city, mode: "insensitive" };
  }
  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { address: { contains: q, mode: "insensitive" } },
    ];
  }

  const branches = await prisma.branch.findMany({
    where,
    include: {
      _count: {
        select: {
          userBranches: { where: { isActive: true } },
          auditLogs: true,
        },
      },
    },
    orderBy: [{ isHeadquarters: "desc" }, { isActive: "desc" }, { name: "asc" }],
  });

  return branches.map((b) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    type: b.type,
    phone: b.phone,
    email: b.email,
    address: b.address,
    city: b.city,
    state: b.state,
    postalCode: b.postalCode,
    country: b.country,
    timezone: b.timezone,
    operatingHours: b.operatingHours,
    isHeadquarters: b.isHeadquarters,
    isActive: b.isActive,
    staffCount: b._count.userBranches,
    auditEventCount: b._count.auditLogs,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  }));
}

export async function getBranchById(ctx: AuthContext, branchId: string) {
  await assertBranchAccess(ctx, branchId);

  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId: ctx.organizationId },
    include: {
      userBranches: {
        where: { isActive: true },
        include: {
          user: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              email: true,
              jobTitle: true,
              status: true,
              userRoles: {
                include: { role: { select: { id: true, code: true, name: true } } },
              },
            },
          },
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      },
      auditLogs: {
        take: 15,
        orderBy: { createdAt: "desc" },
        include: {
          actor: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      },
    },
  });

  if (!branch) {
    throw new NotFoundError("Branch not found.");
  }

  return branch;
}

export async function createBranch(
  ctx: AuthContext,
  input: CreateBranchInput,
  meta: RequestMeta
) {
  const existing = await prisma.branch.findUnique({
    where: {
      organizationId_code: {
        organizationId: ctx.organizationId,
        code: input.code,
      },
    },
  });
  if (existing) {
    throw new ConflictError(`Branch code "${input.code}" is already in use.`);
  }

  return prisma.$transaction(async (tx) => {
    if (input.isHeadquarters) {
      await tx.branch.updateMany({
        where: { organizationId: ctx.organizationId, isHeadquarters: true },
        data: { isHeadquarters: false },
      });
    }

    const created = await tx.branch.create({
      data: {
        organizationId: ctx.organizationId,
        code: input.code,
        name: input.name,
        type: input.type,
        phone: input.phone || null,
        email: input.email || null,
        address: input.address,
        city: input.city,
        state: input.state || null,
        postalCode: input.postalCode || null,
        country: input.country,
        timezone: input.timezone,
        operatingHours: input.operatingHours ?? undefined,
        isHeadquarters: input.isHeadquarters,
        isActive: input.isActive,
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: created.id,
        actorUserId: ctx.userId,
        action: "BRANCH_CREATED",
        entityType: "Branch",
        entityId: created.id,
        summary: `Created branch ${created.name} (${created.code}) in ${created.city}`,
        newValues: {
          code: created.code,
          name: created.name,
          type: created.type,
          city: created.city,
          isHeadquarters: created.isHeadquarters,
          isActive: created.isActive,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return created;
  });
}

export async function updateBranch(
  ctx: AuthContext,
  branchId: string,
  input: UpdateBranchInput,
  meta: RequestMeta
) {
  await assertBranchAccess(ctx, branchId);

  const existing = await prisma.branch.findFirst({
    where: { id: branchId, organizationId: ctx.organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Branch not found.");
  }

  if (input.code && input.code !== existing.code) {
    const duplicate = await prisma.branch.findUnique({
      where: {
        organizationId_code: {
          organizationId: ctx.organizationId,
          code: input.code,
        },
      },
    });
    if (duplicate) {
      throw new ConflictError(`Branch code "${input.code}" is already in use.`);
    }
  }

  if (input.isActive === false && existing.isHeadquarters) {
    throw new ValidationError(
      "Cannot deactivate the Headquarters branch. Assign another headquarters branch first."
    );
  }

  if (input.isActive === false) {
    const activeCount = await prisma.branch.count({
      where: { organizationId: ctx.organizationId, isActive: true },
    });
    if (activeCount <= 1) {
      throw new ValidationError("At least one active branch must remain in the organization.");
    }
  }

  return prisma.$transaction(async (tx) => {
    if (input.isHeadquarters === true && !existing.isHeadquarters) {
      await tx.branch.updateMany({
        where: {
          organizationId: ctx.organizationId,
          isHeadquarters: true,
          id: { not: branchId },
        },
        data: { isHeadquarters: false },
      });
    }

    const updated = await tx.branch.update({
      where: { id: branchId },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state || null } : {}),
        ...(input.postalCode !== undefined
          ? { postalCode: input.postalCode || null }
          : {}),
        ...(input.country !== undefined ? { country: input.country } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.operatingHours !== undefined
          ? { operatingHours: input.operatingHours }
          : {}),
        ...(input.isHeadquarters !== undefined
          ? { isHeadquarters: input.isHeadquarters }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: updated.id,
        actorUserId: ctx.userId,
        action:
          input.isActive !== undefined && input.isActive !== existing.isActive
            ? "BRANCH_STATUS_CHANGED"
            : "BRANCH_UPDATED",
        entityType: "Branch",
        entityId: updated.id,
        summary: `Updated branch ${updated.name} (${updated.code})`,
        previousValues: {
          code: existing.code,
          name: existing.name,
          type: existing.type,
          city: existing.city,
          isHeadquarters: existing.isHeadquarters,
          isActive: existing.isActive,
        },
        newValues: {
          code: updated.code,
          name: updated.name,
          type: updated.type,
          city: updated.city,
          isHeadquarters: updated.isHeadquarters,
          isActive: updated.isActive,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

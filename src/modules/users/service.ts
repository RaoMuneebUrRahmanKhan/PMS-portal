import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { nextSequenceCode, recordAuditLog, type RequestMeta } from "@/lib/audit";
import {
  canAccessBranch,
  resolveScopedBranchIds,
  type AuthContext,
} from "@/lib/permissions-core";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import type { CreateUserInput, UpdateUserInput } from "./schemas";

export interface UserListFilters {
  search?: string;
  status?: "ALL" | "ACTIVE" | "INACTIVE" | "SUSPENDED";
  branchId?: string;
  roleId?: string;
}

export async function listUsers(
  ctx: AuthContext,
  filters: UserListFilters = {}
) {
  const scopedBranchIds = resolveScopedBranchIds(
    ctx,
    filters.branchId && filters.branchId !== "ALL" ? filters.branchId : undefined
  );

  const where: Prisma.UserWhereInput = {
    organizationId: ctx.organizationId,
  };

  if (scopedBranchIds !== null) {
    where.userBranches = {
      some: {
        branchId: { in: scopedBranchIds },
        isActive: true,
      },
    };
  }

  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status;
  }

  if (filters.roleId && filters.roleId !== "ALL") {
    where.userRoles = {
      some: { roleId: filters.roleId },
    };
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { employeeCode: { contains: q, mode: "insensitive" } },
      { jobTitle: { contains: q, mode: "insensitive" } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    include: {
      defaultBranch: { select: { id: true, code: true, name: true } },
      userBranches: {
        where: { isActive: true },
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      },
      userRoles: {
        include: {
          role: { select: { id: true, code: true, name: true, scope: true } },
        },
      },
      _count: {
        select: {
          sessions: {
            where: { revokedAt: null, expiresAt: { gt: new Date() } },
          },
        },
      },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  return users.map((u) => {
    const uniqueRoles = Array.from(
      new Map(u.userRoles.map((ur) => [ur.role.id, ur.role])).values()
    );
    return {
      id: u.id,
      employeeCode: u.employeeCode,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      fullName: `${u.firstName} ${u.lastName}`,
      phone: u.phone,
      jobTitle: u.jobTitle,
      status: u.status,
      allBranchesAccess: u.allBranchesAccess,
      defaultBranch: u.defaultBranch,
      branches: u.userBranches.map((ub) => ({
        id: ub.branch.id,
        code: ub.branch.code,
        name: ub.branch.name,
        city: ub.branch.city,
        isPrimary: ub.isPrimary,
      })),
      roles: uniqueRoles,
      activeSessionsCount: u._count.sessions,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    };
  });
}

export async function getUserDetail(ctx: AuthContext, userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, organizationId: ctx.organizationId },
    include: {
      defaultBranch: { select: { id: true, code: true, name: true } },
      userBranches: {
        where: { isActive: true },
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
        },
      },
      userRoles: {
        include: {
          role: { select: { id: true, code: true, name: true, scope: true } },
        },
      },
      sessions: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          activeBranch: { select: { id: true, code: true, name: true } },
        },
      },
      loginHistory: {
        orderBy: { createdAt: "desc" },
        take: 15,
      },
    },
  });

  if (!user) {
    throw new NotFoundError("Staff account not found.");
  }

  // Enforce branch isolation for non-all-branch admins
  if (!ctx.allBranchesAccess && !ctx.isSuperAdmin && user.id !== ctx.userId) {
    const sharesBranch = user.userBranches.some((ub) =>
      canAccessBranch(ctx, ub.branchId)
    );
    if (!sharesBranch) {
      throw new ForbiddenError(
        "You cannot view staff accounts outside your authorized branches."
      );
    }
  }

  return {
    id: user.id,
    employeeCode: user.employeeCode,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`,
    phone: user.phone,
    jobTitle: user.jobTitle,
    status: user.status,
    allBranchesAccess: user.allBranchesAccess,
    defaultBranch: user.defaultBranch,
    lastLoginAt: user.lastLoginAt,
    passwordChangedAt: user.passwordChangedAt,
    createdAt: user.createdAt,
    branches: user.userBranches.map((ub) => ({
      id: ub.branch.id,
      code: ub.branch.code,
      name: ub.branch.name,
      city: ub.branch.city,
      isPrimary: ub.isPrimary,
    })),
    roles: Array.from(
      new Map(user.userRoles.map((ur) => [ur.role.id, ur.role])).values()
    ),
    sessions: user.sessions.map((s) => ({
      id: s.id,
      activeBranch: s.activeBranch,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt,
      isCurrent: s.id === ctx.sessionId,
      isActive: s.revokedAt === null && s.expiresAt > new Date(),
    })),
    loginHistory: user.loginHistory,
  };
}

export async function createUser(
  ctx: AuthContext,
  input: CreateUserInput,
  meta: RequestMeta
) {
  const normalizedEmail = input.email.toLowerCase();

  const existingEmail = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (existingEmail) {
    throw new ConflictError(`An account with email "${normalizedEmail}" already exists.`);
  }

  const role = await prisma.role.findFirst({
    where: {
      id: input.roleId,
      organizationId: ctx.organizationId,
      isActive: true,
    },
  });
  if (!role) {
    throw new ValidationError("Selected role is invalid or inactive.");
  }

  // Prevent privilege escalation by non-super-admins
  if (!ctx.isSuperAdmin) {
    if (role.code === "SUPER_ADMIN" || role.scope === "ORGANIZATION") {
      throw new ForbiddenError(
        "Only a Super Admin can assign organization-wide or Super Admin roles."
      );
    }
    if (input.allBranchesAccess) {
      throw new ForbiddenError(
        "Only a Super Admin can grant All Branches access."
      );
    }
    for (const branchId of input.branchIds) {
      if (!canAccessBranch(ctx, branchId)) {
        throw new ForbiddenError(
          "You cannot assign staff to branches you are not authorized to manage."
        );
      }
    }
  }

  const uniqueBranchIds = Array.from(new Set(input.branchIds));
  if (!uniqueBranchIds.includes(input.primaryBranchId)) {
    throw new ValidationError("Primary branch must be included in assigned branches.");
  }

  const validBranches = await prisma.branch.findMany({
    where: {
      id: { in: uniqueBranchIds },
      organizationId: ctx.organizationId,
    },
  });
  if (validBranches.length !== uniqueBranchIds.length) {
    throw new ValidationError("One or more selected branches do not exist.");
  }

  const passwordHash = await hashPassword(input.password);
  const effectiveAllBranches =
    role.code === "SUPER_ADMIN" ? true : input.allBranchesAccess;

  return prisma.$transaction(async (tx) => {
    const employeeCode = await nextSequenceCode(
      ctx.organizationId,
      "EMPLOYEE",
      "EMP",
      4,
      tx
    );

    const created = await tx.user.create({
      data: {
        organizationId: ctx.organizationId,
        employeeCode,
        email: normalizedEmail,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone || null,
        jobTitle: input.jobTitle || null,
        status: input.status,
        allBranchesAccess: effectiveAllBranches,
        defaultBranchId: input.primaryBranchId,
        passwordChangedAt: new Date(),
      },
    });

    await tx.userBranch.createMany({
      data: uniqueBranchIds.map((branchId) => ({
        userId: created.id,
        branchId,
        isPrimary: branchId === input.primaryBranchId,
        isActive: true,
        assignedById: ctx.userId,
      })),
    });

    if (role.scope === "ORGANIZATION") {
      await tx.userRole.create({
        data: {
          userId: created.id,
          roleId: role.id,
          branchId: null,
          assignedById: ctx.userId,
        },
      });
    } else {
      await tx.userRole.createMany({
        data: uniqueBranchIds.map((branchId) => ({
          userId: created.id,
          roleId: role.id,
          branchId,
          assignedById: ctx.userId,
        })),
      });
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: input.primaryBranchId,
        actorUserId: ctx.userId,
        action: "USER_CREATED",
        entityType: "User",
        entityId: created.id,
        summary: `Created staff account ${created.firstName} ${created.lastName} (${employeeCode}) with role ${role.name}`,
        newValues: {
          employeeCode,
          email: normalizedEmail,
          role: role.code,
          status: created.status,
          branchIds: uniqueBranchIds,
          allBranchesAccess: effectiveAllBranches,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return created;
  });
}

export async function updateUser(
  ctx: AuthContext,
  userId: string,
  input: UpdateUserInput,
  meta: RequestMeta
) {
  const existing = await prisma.user.findFirst({
    where: { id: userId, organizationId: ctx.organizationId },
    include: {
      userBranches: { where: { isActive: true } },
      userRoles: { include: { role: true } },
    },
  });
  if (!existing) {
    throw new NotFoundError("Staff account not found.");
  }

  const targetIsSuperAdmin = existing.userRoles.some(
    (ur) => ur.role.code === "SUPER_ADMIN"
  );

  // Enforce branch scope & prevent non-SuperAdmin from editing Super Admins
  if (!ctx.isSuperAdmin) {
    if (targetIsSuperAdmin) {
      throw new ForbiddenError("Only a Super Admin can modify a Super Admin account.");
    }
    const sharesBranch = existing.userBranches.some((ub) =>
      canAccessBranch(ctx, ub.branchId)
    );
    if (!sharesBranch) {
      throw new ForbiddenError(
        "You cannot modify staff accounts outside your authorized branches."
      );
    }
    if (input.allBranchesAccess === true) {
      throw new ForbiddenError("Only a Super Admin can grant All Branches access.");
    }
  }

  if (
    userId === ctx.userId &&
    input.status &&
    input.status !== "ACTIVE"
  ) {
    throw new ValidationError("You cannot deactivate or suspend your own active account.");
  }

  // Ensure at least one active Super Admin remains
  if (
    targetIsSuperAdmin &&
    input.status &&
    input.status !== "ACTIVE"
  ) {
    const activeSuperAdmins = await prisma.user.count({
      where: {
        organizationId: ctx.organizationId,
        status: "ACTIVE",
        userRoles: { some: { role: { code: "SUPER_ADMIN" } } },
      },
    });
    if (activeSuperAdmins <= 1) {
      throw new ValidationError(
        "Cannot deactivate the last active Super Admin account."
      );
    }
  }

  let newRole = existing.userRoles[0]?.role ?? null;
  if (input.roleId) {
    const foundRole = await prisma.role.findFirst({
      where: {
        id: input.roleId,
        organizationId: ctx.organizationId,
        isActive: true,
      },
    });
    if (!foundRole) {
      throw new ValidationError("Selected role is invalid or inactive.");
    }
    if (!ctx.isSuperAdmin && (foundRole.code === "SUPER_ADMIN" || foundRole.scope === "ORGANIZATION")) {
      throw new ForbiddenError(
        "Only a Super Admin can assign organization-wide or Super Admin roles."
      );
    }
    newRole = foundRole;
  }

  const targetBranchIds = input.branchIds
    ? Array.from(new Set(input.branchIds))
    : existing.userBranches.map((ub) => ub.branchId);

  if (input.branchIds && !ctx.isSuperAdmin) {
    for (const branchId of targetBranchIds) {
      if (!canAccessBranch(ctx, branchId)) {
        throw new ForbiddenError(
          "You cannot assign branches you are not authorized to manage."
        );
      }
    }
  }

  const targetPrimaryBranchId =
    input.primaryBranchId ??
    (existing.defaultBranchId && targetBranchIds.includes(existing.defaultBranchId)
      ? existing.defaultBranchId
      : targetBranchIds[0] ?? null);

  if (targetPrimaryBranchId && !targetBranchIds.includes(targetPrimaryBranchId)) {
    throw new ValidationError("Primary branch must be one of the assigned branches.");
  }

  const newPasswordHash =
    input.resetPassword && input.resetPassword.length > 0
      ? await hashPassword(input.resetPassword)
      : undefined;

  const statusChanged = input.status !== undefined && input.status !== existing.status;
  const shouldRevokeSessions =
    (statusChanged && input.status !== "ACTIVE") || Boolean(newPasswordHash);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle || null } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.allBranchesAccess !== undefined
          ? { allBranchesAccess: input.allBranchesAccess }
          : {}),
        ...(targetPrimaryBranchId !== undefined
          ? { defaultBranchId: targetPrimaryBranchId }
          : {}),
        ...(newPasswordHash
          ? { passwordHash: newPasswordHash, passwordChangedAt: new Date() }
          : {}),
      },
    });

    if (input.branchIds) {
      await tx.userBranch.deleteMany({ where: { userId } });
      await tx.userBranch.createMany({
        data: targetBranchIds.map((branchId) => ({
          userId,
          branchId,
          isPrimary: branchId === targetPrimaryBranchId,
          isActive: true,
          assignedById: ctx.userId,
        })),
      });
    }

    if ((input.roleId || input.branchIds) && newRole) {
      await tx.userRole.deleteMany({ where: { userId } });
      if (newRole.scope === "ORGANIZATION") {
        await tx.userRole.create({
          data: {
            userId,
            roleId: newRole.id,
            branchId: null,
            assignedById: ctx.userId,
          },
        });
      } else {
        await tx.userRole.createMany({
          data: targetBranchIds.map((branchId) => ({
            userId,
            roleId: newRole.id,
            branchId,
            assignedById: ctx.userId,
          })),
        });
      }
    }

    let revokedCount = 0;
    if (shouldRevokeSessions) {
      const revoked = await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      revokedCount = revoked.count;
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: targetPrimaryBranchId,
        actorUserId: ctx.userId,
        action: statusChanged ? "USER_STATUS_CHANGED" : "USER_UPDATED",
        entityType: "User",
        entityId: updated.id,
        summary: statusChanged
          ? `Changed status of ${updated.firstName} ${updated.lastName} (${updated.employeeCode}) from ${existing.status} to ${updated.status}`
          : `Updated staff account ${updated.firstName} ${updated.lastName} (${updated.employeeCode})`,
        previousValues: {
          status: existing.status,
          jobTitle: existing.jobTitle,
          allBranchesAccess: existing.allBranchesAccess,
          branchIds: existing.userBranches.map((ub) => ub.branchId),
          role: existing.userRoles[0]?.role.code ?? null,
        },
        newValues: {
          status: updated.status,
          jobTitle: updated.jobTitle,
          allBranchesAccess: updated.allBranchesAccess,
          branchIds: targetBranchIds,
          role: newRole?.code ?? null,
          passwordReset: Boolean(newPasswordHash),
          revokedSessions: revokedCount,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function revokeSessionById(
  ctx: AuthContext,
  sessionId: string,
  meta: RequestMeta
) {
  const session = await prisma.userSession.findUnique({
    where: { id: sessionId },
    include: {
      user: {
        include: { userBranches: { where: { isActive: true } } },
      },
    },
  });

  if (!session || session.user.organizationId !== ctx.organizationId) {
    throw new NotFoundError("Session not found.");
  }

  const isOwnSession = session.userId === ctx.userId;
  if (!isOwnSession && !ctx.isSuperAdmin && !ctx.allBranchesAccess) {
    const sharesBranch = session.user.userBranches.some((ub) =>
      canAccessBranch(ctx, ub.branchId)
    );
    if (!sharesBranch) {
      throw new ForbiddenError("You cannot revoke sessions outside your authorized branches.");
    }
  }

  if (session.revokedAt) {
    return session;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: session.activeBranchId,
        actorUserId: ctx.userId,
        action: "SESSION_REVOKED",
        entityType: "UserSession",
        entityId: sessionId,
        summary: `Revoked active session for ${session.user.email}`,
        metadata: { targetUserId: session.userId, isOwnSession },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import { ForbiddenError } from "@/lib/errors";

export interface BranchSummary {
  id: string;
  code: string;
  name: string;
  city: string;
  isHeadquarters: boolean;
  isActive: boolean;
  isPrimary?: boolean;
}

export interface RoleSummary {
  id: string;
  code: string;
  name: string;
  scope: "ORGANIZATION" | "BRANCH";
  branchId: string | null;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  sessionTokenId: string;
  organizationId: string;
  organizationName: string;
  currency: string;
  timezone: string;
  employeeCode: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  jobTitle: string | null;
  allBranchesAccess: boolean;
  isSuperAdmin: boolean;
  activeBranchId: string | null;
  authorizedBranches: BranchSummary[];
  roles: RoleSummary[];
  globalPermissions: string[];
  branchPermissions: Record<string, string[]>;
  effectivePermissions: string[];
}

export function canAccessBranch(
  ctx: Pick<AuthContext, "allBranchesAccess" | "isSuperAdmin" | "authorizedBranches">,
  branchId: string
): boolean {
  if (ctx.allBranchesAccess || ctx.isSuperAdmin) return true;
  return ctx.authorizedBranches.some((b) => b.id === branchId);
}

export function computeEffectivePermissions(
  ctx: Pick<
    AuthContext,
    | "allBranchesAccess"
    | "isSuperAdmin"
    | "authorizedBranches"
    | "activeBranchId"
    | "globalPermissions"
    | "branchPermissions"
  >,
  targetBranchId?: string | null
): string[] {
  const perms = new Set<string>(ctx.globalPermissions);

  if (targetBranchId) {
    if (!canAccessBranch(ctx, targetBranchId)) {
      return [];
    }
    for (const p of ctx.branchPermissions[targetBranchId] ?? []) {
      perms.add(p);
    }
    return Array.from(perms);
  }

  if (ctx.activeBranchId && canAccessBranch(ctx, ctx.activeBranchId)) {
    for (const p of ctx.branchPermissions[ctx.activeBranchId] ?? []) {
      perms.add(p);
    }
    return Array.from(perms);
  }

  for (const branch of ctx.authorizedBranches) {
    for (const p of ctx.branchPermissions[branch.id] ?? []) {
      perms.add(p);
    }
  }

  return Array.from(perms);
}

export function hasPermission(
  ctx: Pick<
    AuthContext,
    | "allBranchesAccess"
    | "isSuperAdmin"
    | "authorizedBranches"
    | "activeBranchId"
    | "globalPermissions"
    | "branchPermissions"
  >,
  permissionCode: string,
  targetBranchId?: string | null
): boolean {
  if (ctx.isSuperAdmin) return true;
  if (targetBranchId && !canAccessBranch(ctx, targetBranchId)) {
    return false;
  }
  const effective = computeEffectivePermissions(ctx, targetBranchId);
  return effective.includes(permissionCode);
}

export function hasAnyPermission(
  ctx: Pick<
    AuthContext,
    | "allBranchesAccess"
    | "isSuperAdmin"
    | "authorizedBranches"
    | "activeBranchId"
    | "globalPermissions"
    | "branchPermissions"
  >,
  permissionCodes: string[],
  targetBranchId?: string | null
): boolean {
  return permissionCodes.some((code) => hasPermission(ctx, code, targetBranchId));
}

export function resolveScopedBranchIds(
  ctx: Pick<
    AuthContext,
    "allBranchesAccess" | "isSuperAdmin" | "authorizedBranches" | "activeBranchId"
  >,
  requestedBranchId?: string | null
): string[] | null {
  if (requestedBranchId && requestedBranchId !== "ALL") {
    if (!canAccessBranch(ctx, requestedBranchId)) {
      throw new ForbiddenError("You are not authorized to access the requested branch.");
    }
    return [requestedBranchId];
  }

  if (requestedBranchId === "ALL") {
    if (ctx.allBranchesAccess || ctx.isSuperAdmin) {
      return null;
    }
    return ctx.authorizedBranches.map((b) => b.id);
  }

  if (ctx.activeBranchId) {
    if (!canAccessBranch(ctx, ctx.activeBranchId)) {
      throw new ForbiddenError("Active branch context is not authorized.");
    }
    return [ctx.activeBranchId];
  }

  if (ctx.allBranchesAccess || ctx.isSuperAdmin) {
    return null;
  }

  return ctx.authorizedBranches.map((b) => b.id);
}

export async function loadAuthContextBySessionToken(
  sessionTokenId: string
): Promise<AuthContext | null> {
  const userSession = await prisma.userSession.findUnique({
    where: { tokenId: sessionTokenId },
    include: {
      user: {
        include: {
          organization: true,
          userBranches: {
            where: { isActive: true },
            include: { branch: true },
            orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
          },
          userRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!userSession) return null;
  if (userSession.revokedAt !== null) return null;
  if (userSession.expiresAt <= new Date()) return null;

  const user = userSession.user;
  if (!user || user.status !== "ACTIVE" || !user.organization.isActive) {
    return null;
  }

  const activeUserRoles = user.userRoles.filter((ur) => ur.role.isActive);
  const isSuperAdmin = activeUserRoles.some(
    (ur) => ur.role.code === "SUPER_ADMIN" && ur.branchId === null
  );
  const allBranchesAccess = user.allBranchesAccess || isSuperAdmin;

  let authorizedBranches: BranchSummary[];
  if (allBranchesAccess) {
    const orgBranches = await prisma.branch.findMany({
      where: { organizationId: user.organizationId },
      orderBy: [{ isHeadquarters: "desc" }, { name: "asc" }],
    });
    authorizedBranches = orgBranches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      city: b.city,
      isHeadquarters: b.isHeadquarters,
      isActive: b.isActive,
      isPrimary: b.id === user.defaultBranchId,
    }));
  } else {
    authorizedBranches = user.userBranches
      .filter((ub) => ub.branch.isActive)
      .map((ub) => ({
        id: ub.branch.id,
        code: ub.branch.code,
        name: ub.branch.name,
        city: ub.branch.city,
        isHeadquarters: ub.branch.isHeadquarters,
        isActive: ub.branch.isActive,
        isPrimary: ub.isPrimary,
      }));
  }

  const globalPermSet = new Set<string>();
  const branchPermMap: Record<string, Set<string>> = {};

  for (const ur of activeUserRoles) {
    const permCodes = ur.role.rolePermissions.map((rp) => rp.permission.code);
    if (ur.branchId === null) {
      for (const code of permCodes) globalPermSet.add(code);
    } else if (authorizedBranches.some((b) => b.id === ur.branchId)) {
      if (!branchPermMap[ur.branchId]) {
        branchPermMap[ur.branchId] = new Set<string>();
      }
      for (const code of permCodes) branchPermMap[ur.branchId].add(code);
    }
  }

  let activeBranchId: string | null = userSession.activeBranchId;
  if (activeBranchId && !authorizedBranches.some((b) => b.id === activeBranchId)) {
    activeBranchId = null;
  }
  if (!activeBranchId && !allBranchesAccess) {
    activeBranchId =
      authorizedBranches.find((b) => b.isPrimary)?.id ??
      authorizedBranches[0]?.id ??
      null;
  }

  const globalPermissions = Array.from(globalPermSet);
  const branchPermissions: Record<string, string[]> = {};
  for (const [bId, set] of Object.entries(branchPermMap)) {
    branchPermissions[bId] = Array.from(set);
  }

  const partialCtx = {
    allBranchesAccess,
    isSuperAdmin,
    authorizedBranches,
    activeBranchId,
    globalPermissions,
    branchPermissions,
  };

  return {
    userId: user.id,
    sessionId: userSession.id,
    sessionTokenId: userSession.tokenId,
    organizationId: user.organizationId,
    organizationName: user.organization.name,
    currency: user.organization.currency,
    timezone: user.organization.timezone,
    employeeCode: user.employeeCode,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`,
    jobTitle: user.jobTitle,
    allBranchesAccess,
    isSuperAdmin,
    activeBranchId,
    authorizedBranches,
    roles: activeUserRoles.map((ur) => ({
      id: ur.role.id,
      code: ur.role.code,
      name: ur.role.name,
      scope: ur.role.scope,
      branchId: ur.branchId,
    })),
    globalPermissions,
    branchPermissions,
    effectivePermissions: computeEffectivePermissions(partialCtx),
  };
}

export async function assertBranchAccess(
  ctx: AuthContext,
  branchId: string,
  auditOnDeny = true
): Promise<void> {
  if (!canAccessBranch(ctx, branchId)) {
    if (auditOnDeny) {
      await recordAuditLog({
        organizationId: ctx.organizationId,
        branchId: ctx.activeBranchId,
        actorUserId: ctx.userId,
        action: "ACCESS_DENIED",
        entityType: "Branch",
        entityId: branchId,
        summary: `Blocked cross-branch access attempt by ${ctx.email} to branch ${branchId}`,
        metadata: {
          attemptedBranchId: branchId,
          authorizedBranchIds: ctx.authorizedBranches.map((b) => b.id),
        },
      }).catch(() => {});
    }
    throw new ForbiddenError("You are not authorized to access records for this branch.");
  }
}

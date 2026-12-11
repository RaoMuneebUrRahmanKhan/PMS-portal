import { prisma } from "@/lib/prisma";
import { resolveScopedBranchIds, type AuthContext } from "@/lib/permissions";

export async function getDashboardOverview(ctx: AuthContext) {
  const scopedBranchIds = resolveScopedBranchIds(ctx);
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const branchWhere = {
    organizationId: ctx.organizationId,
    ...(scopedBranchIds !== null ? { id: { in: scopedBranchIds } } : {}),
  };

  const userWhere = {
    organizationId: ctx.organizationId,
    ...(scopedBranchIds !== null
      ? {
          userBranches: {
            some: { branchId: { in: scopedBranchIds }, isActive: true },
          },
        }
      : {}),
  };

  const auditWhere = {
    organizationId: ctx.organizationId,
    ...(scopedBranchIds !== null ? { branchId: { in: scopedBranchIds } } : {}),
  };

  const [
    branches,
    totalStaff,
    activeStaff,
    inactiveStaff,
    activeSessions,
    recentLoginsSuccess,
    recentLoginsFailed,
    rolesCount,
    permissionsCount,
    recentAuditLogs,
    roleDistributionRaw,
    totalPatients,
    activeDoctors,
    todaysAppointments,
  ] = await Promise.all([
    prisma.branch.findMany({
      where: branchWhere,
      include: {
        _count: {
          select: {
            userBranches: { where: { isActive: true } },
            auditLogs: true,
          },
        },
      },
      orderBy: [{ isHeadquarters: "desc" }, { name: "asc" }],
    }),
    prisma.user.count({ where: userWhere }),
    prisma.user.count({ where: { ...userWhere, status: "ACTIVE" } }),
    prisma.user.count({ where: { ...userWhere, status: { not: "ACTIVE" } } }),
    prisma.userSession.count({
      where: {
        revokedAt: null,
        expiresAt: { gt: now },
        user: userWhere,
      },
    }),
    prisma.loginHistory.count({
      where: {
        success: true,
        createdAt: { gte: sevenDaysAgo },
        user: userWhere,
      },
    }),
    prisma.loginHistory.count({
      where: {
        success: false,
        createdAt: { gte: sevenDaysAgo },
        ...(scopedBranchIds !== null
          ? { user: userWhere }
          : { organizationId: ctx.organizationId }),
      },
    }),
    prisma.role.count({
      where: { organizationId: ctx.organizationId, isActive: true },
    }),
    prisma.permission.count(),
    prisma.auditLog.findMany({
      where: auditWhere,
      include: {
        actor: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
        branch: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.userRole.findMany({
      where: {
        user: userWhere,
        ...(scopedBranchIds !== null
          ? { OR: [{ branchId: { in: scopedBranchIds } }, { branchId: null }] }
          : {}),
      },
      include: {
        role: { select: { code: true, name: true } },
      },
    }),
    prisma.patient.count({
      where: { organizationId: ctx.organizationId, status: "ACTIVE" },
    }),
    prisma.doctor.count({
      where: {
        organizationId: ctx.organizationId,
        status: "ACTIVE",
        ...(scopedBranchIds !== null
          ? {
              doctorBranches: {
                some: { branchId: { in: scopedBranchIds }, isActive: true },
              },
            }
          : {}),
      },
    }),
    prisma.appointment.count({
      where: {
        organizationId: ctx.organizationId,
        ...(scopedBranchIds !== null ? { branchId: { in: scopedBranchIds } } : {}),
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        scheduledStart: { gte: todayStart, lte: todayEnd },
      },
    }),
  ]);

  // Count distinct users per role
  const roleUserSets = new Map<string, { role: string; users: Set<string> }>();
  for (const ur of roleDistributionRaw) {
    const existing = roleUserSets.get(ur.role.code) ?? {
      role: ur.role.name,
      users: new Set<string>(),
    };
    existing.users.add(ur.userId);
    roleUserSets.set(ur.role.code, existing);
  }

  const staffByRole = Array.from(roleUserSets.values())
    .map((entry) => ({ role: entry.role, count: entry.users.size }))
    .sort((a, b) => b.count - a.count);

  const activeBranch =
    ctx.activeBranchId
      ? ctx.authorizedBranches.find((b) => b.id === ctx.activeBranchId) ?? null
      : null;

  return {
    scope: {
      mode: activeBranch ? "BRANCH" : "CONSOLIDATED",
      activeBranch,
      authorizedBranchCount: ctx.authorizedBranches.length,
    },
    kpis: {
      totalBranches: branches.length,
      activeBranches: branches.filter((b) => b.isActive).length,
      totalStaff,
      activeStaff,
      inactiveStaff,
      activeSessions,
      recentLoginsSuccess,
      recentLoginsFailed,
      rolesCount,
      permissionsCount,
      totalPatients,
      activeDoctors,
      todaysAppointments,
    },
    branches: branches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      city: b.city,
      type: b.type,
      isHeadquarters: b.isHeadquarters,
      isActive: b.isActive,
      staffCount: b._count.userBranches,
      auditEventCount: b._count.auditLogs,
    })),
    staffByRole,
    recentAuditLogs,
  };
}

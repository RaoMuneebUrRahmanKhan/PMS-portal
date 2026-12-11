import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { recordAuditLog, type RequestMeta } from "@/lib/audit";
import type { AuthContext } from "@/lib/permissions";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { ChangePasswordInput, UpdateOrganizationInput } from "./schemas";

export async function getSettingsOverview(ctx: AuthContext) {
  const [organization, mySessions, sequenceCounters] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: ctx.organizationId },
    }),
    prisma.userSession.findMany({
      where: {
        userId: ctx.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        activeBranch: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.sequenceCounter.findMany({
      where: { organizationId: ctx.organizationId },
      orderBy: { key: "asc" },
    }),
  ]);

  if (!organization) {
    throw new NotFoundError("Organization not found.");
  }

  return {
    organization,
    sequenceCounters,
    mySessions: mySessions.map((s) => ({
      id: s.id,
      activeBranch: s.activeBranch,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isCurrent: s.id === ctx.sessionId,
    })),
  };
}

export async function updateOrganizationSettings(
  ctx: AuthContext,
  input: UpdateOrganizationInput,
  meta: RequestMeta
) {
  const existing = await prisma.organization.findUnique({
    where: { id: ctx.organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Organization not found.");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.organization.update({
      where: { id: ctx.organizationId },
      data: {
        name: input.name,
        currency: input.currency,
        timezone: input.timezone,
        toothNumberingSystem: input.toothNumberingSystem,
        phone: input.phone || null,
        email: input.email || null,
        website: input.website || null,
        address: input.address || null,
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: null,
        actorUserId: ctx.userId,
        action: "ORG_SETTINGS_UPDATED",
        entityType: "Organization",
        entityId: updated.id,
        summary: `Updated organization configuration for ${updated.name}`,
        previousValues: {
          name: existing.name,
          currency: existing.currency,
          timezone: existing.timezone,
          toothNumberingSystem: existing.toothNumberingSystem,
        },
        newValues: {
          name: updated.name,
          currency: updated.currency,
          timezone: updated.timezone,
          toothNumberingSystem: updated.toothNumberingSystem,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function changeOwnPassword(
  ctx: AuthContext,
  input: ChangePasswordInput,
  meta: RequestMeta
) {
  const user = await prisma.user.findUnique({ where: { id: ctx.userId } });
  if (!user) throw new NotFoundError("User not found.");

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new ValidationError("Current password is incorrect.");
  }

  const newHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: ctx.userId },
      data: {
        passwordHash: newHash,
        passwordChangedAt: new Date(),
      },
    });

    let revokedOthers = 0;
    if (input.revokeOtherSessions) {
      const revoked = await tx.userSession.updateMany({
        where: {
          userId: ctx.userId,
          id: { not: ctx.sessionId },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      revokedOthers = revoked.count;
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: ctx.activeBranchId,
        actorUserId: ctx.userId,
        action: "PASSWORD_CHANGED",
        entityType: "User",
        entityId: ctx.userId,
        summary: `${ctx.fullName} changed their account password`,
        metadata: { revokedOtherSessions: revokedOthers },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );
  });
}

import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { loadAuthContextBySessionToken } from "@/lib/permissions-core";
import { ForbiddenError } from "@/lib/errors";
import { getBranchById, listBranches } from "@/modules/branches/service";
import { createUser, listUsers, updateUser } from "@/modules/users/service";

const createdSessionIds: string[] = [];
const createdUserIds: string[] = [];

async function createTestSessionForEmail(email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const tokenId = `test-session-${crypto.randomUUID()}`;
  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      tokenId,
      activeBranchId: user.allBranchesAccess ? null : user.defaultBranchId,
      expiresAt: new Date(Date.now() + 3600_000),
    },
  });
  createdSessionIds.push(session.id);
  const ctx = await loadAuthContextBySessionToken(tokenId);
  if (!ctx) throw new Error(`Failed to load AuthContext for ${email}`);
  return { session, ctx };
}

describe("PostgreSQL Integration: Multi-Branch Isolation, RBAC & Session Revocation", () => {
  let gulbergBranchId: string;
  let dhaBranchId: string;
  let dentistRoleId: string;
  let superAdminRoleId: string;

  beforeAll(async () => {
    const gulberg = await prisma.branch.findFirstOrThrow({
      where: { code: "DV-LHR-01" },
    });
    const dha = await prisma.branch.findFirstOrThrow({
      where: { code: "DV-LHR-02" },
    });
    const dentistRole = await prisma.role.findFirstOrThrow({
      where: { code: "DENTIST" },
    });
    const superRole = await prisma.role.findFirstOrThrow({
      where: { code: "SUPER_ADMIN" },
    });

    gulbergBranchId = gulberg.id;
    dhaBranchId = dha.id;
    dentistRoleId = dentistRole.id;
    superAdminRoleId = superRole.id;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { entityId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdSessionIds.length > 0) {
      await prisma.userSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
    await prisma.$disconnect();
  });

  it("enforces strict cross-branch isolation for Branch Admin", async () => {
    const { ctx: gulbergAdminCtx } = await createTestSessionForEmail(
      "gulberg.admin@davincidental.pk"
    );

    // Can list only Gulberg branch
    const visibleBranches = await listBranches(gulbergAdminCtx);
    expect(visibleBranches.map((b) => b.id)).toEqual([gulbergBranchId]);

    // Cannot inspect DHA branch detail
    await expect(
      getBranchById(gulbergAdminCtx, dhaBranchId)
    ).rejects.toThrow(ForbiddenError);

    // Cannot list DHA-only staff (e.g. reception.dha@davincidental.pk)
    const visibleUsers = await listUsers(gulbergAdminCtx);
    expect(
      visibleUsers.some((u) => u.email === "reception.dha@davincidental.pk")
    ).toBe(false);

    // Cannot escalate privileges to SUPER_ADMIN
    await expect(
      createUser(
        gulbergAdminCtx,
        {
          firstName: "Escalation",
          lastName: "Attempt",
          email: `escalation-${Date.now()}@davincidental.pk`,
          password: "ValidPassword1",
          status: "ACTIVE",
          allBranchesAccess: false,
          roleId: superAdminRoleId,
          branchIds: [gulbergBranchId],
          primaryBranchId: gulbergBranchId,
        },
        { ipAddress: "127.0.0.1", userAgent: "vitest" }
      )
    ).rejects.toThrow(ForbiddenError);

    // Cannot create staff assigned to unauthorized DHA branch
    await expect(
      createUser(
        gulbergAdminCtx,
        {
          firstName: "CrossBranch",
          lastName: "Attempt",
          email: `crossbranch-${Date.now()}@davincidental.pk`,
          password: "ValidPassword1",
          status: "ACTIVE",
          allBranchesAccess: false,
          roleId: dentistRoleId,
          branchIds: [dhaBranchId],
          primaryBranchId: dhaBranchId,
        },
        { ipAddress: "127.0.0.1", userAgent: "vitest" }
      )
    ).rejects.toThrow(ForbiddenError);
  });

  it("creates staff with audit log and immediately revokes active sessions upon deactivation", async () => {
    const { ctx: superAdminCtx } = await createTestSessionForEmail(
      "admin@davincidental.pk"
    );

    const uniqueEmail = `test.dentist.${Date.now()}@davincidental.pk`;
    const created = await createUser(
      superAdminCtx,
      {
        firstName: "Test",
        lastName: "Clinician",
        email: uniqueEmail,
        jobTitle: "Visiting Prosthodontist",
        password: "ClinicPassword1",
        status: "ACTIVE",
        allBranchesAccess: false,
        roleId: dentistRoleId,
        branchIds: [gulbergBranchId],
        primaryBranchId: gulbergBranchId,
      },
      { ipAddress: "127.0.0.1", userAgent: "vitest" }
    );
    createdUserIds.push(created.id);

    expect(created.employeeCode).toMatch(/^EMP-\d{4}$/);

    // Verify USER_CREATED audit log exists
    const createAudit = await prisma.auditLog.findFirst({
      where: { entityId: created.id, action: "USER_CREATED" },
    });
    expect(createAudit).not.toBeNull();

    // Simulate active login session for the newly created user
    const { session: newUserSession } = await createTestSessionForEmail(uniqueEmail);
    const activeCtxBefore = await loadAuthContextBySessionToken(
      newUserSession.tokenId
    );
    expect(activeCtxBefore).not.toBeNull();

    // Deactivate user via Super Admin
    await updateUser(
      superAdminCtx,
      created.id,
      { status: "INACTIVE" },
      { ipAddress: "127.0.0.1", userAgent: "vitest" }
    );

    // Active session must immediately be invalid
    const activeCtxAfter = await loadAuthContextBySessionToken(
      newUserSession.tokenId
    );
    expect(activeCtxAfter).toBeNull();

    // Verify USER_STATUS_CHANGED audit log exists
    const statusAudit = await prisma.auditLog.findFirst({
      where: { entityId: created.id, action: "USER_STATUS_CHANGED" },
    });
    expect(statusAudit).not.toBeNull();
  });
});

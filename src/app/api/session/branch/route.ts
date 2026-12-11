import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertBranchAccess, requireAuth } from "@/lib/permissions";
import { extractRequestMeta, recordAuditLog } from "@/lib/audit";
import { ForbiddenError, handleApiError } from "@/lib/errors";

const switchBranchSchema = z.object({
  branchId: z.string().nullable(),
});

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth();
    const body = await request.json();
    const { branchId } = switchBranchSchema.parse(body);
    const meta = extractRequestMeta(request.headers);

    if (branchId === null) {
      if (!ctx.allBranchesAccess && !ctx.isSuperAdmin) {
        throw new ForbiddenError(
          "Consolidated All-Branches view is restricted to organization-wide administrators."
        );
      }
    } else {
      await assertBranchAccess(ctx, branchId);
    }

    await prisma.userSession.update({
      where: { id: ctx.sessionId },
      data: {
        activeBranchId: branchId,
        lastActiveAt: new Date(),
      },
    });

    const targetBranch = branchId
      ? ctx.authorizedBranches.find((b) => b.id === branchId)
      : null;

    await recordAuditLog({
      organizationId: ctx.organizationId,
      branchId,
      actorUserId: ctx.userId,
      action: "BRANCH_CONTEXT_SWITCHED",
      entityType: "UserSession",
      entityId: ctx.sessionId,
      summary: targetBranch
        ? `${ctx.fullName} switched active branch to ${targetBranch.name} (${targetBranch.code})`
        : `${ctx.fullName} switched to Consolidated All-Branches view`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return NextResponse.json({
      activeBranchId: branchId,
      activeBranch: targetBranch,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

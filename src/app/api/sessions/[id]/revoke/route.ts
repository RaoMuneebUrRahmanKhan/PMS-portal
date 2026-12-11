import { NextResponse } from "next/server";
import { hasPermission, requireAuth } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { ForbiddenError, handleApiError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { revokeSessionById } from "@/modules/users/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireAuth();

    const target = await prisma.userSession.findUnique({
      where: { id },
      select: { userId: true },
    });

    if (target && target.userId !== ctx.userId && !hasPermission(ctx, "users:edit")) {
      throw new ForbiddenError("You do not have permission to revoke another user's session.");
    }

    const meta = extractRequestMeta(request.headers);
    await revokeSessionById(ctx, id, meta);
    return NextResponse.json({ revoked: true });
  } catch (error) {
    return handleApiError(error);
  }
}

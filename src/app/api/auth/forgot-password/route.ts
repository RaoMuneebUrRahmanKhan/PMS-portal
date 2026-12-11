import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { extractRequestMeta, recordAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid work email address"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email } = forgotPasswordSchema.parse(body);
    const normalizedEmail = email.toLowerCase();
    const meta = extractRequestMeta(request.headers);

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, organizationId: true, defaultBranchId: true, email: true },
    });

    if (user) {
      await recordAuditLog({
        organizationId: user.organizationId,
        branchId: user.defaultBranchId,
        actorUserId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        entityType: "Auth",
        entityId: user.id,
        summary: `Password reset requested for ${user.email}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    // Always return identical response to prevent account enumeration
    return NextResponse.json({
      message:
        "If an active DaVinci staff account matches that email, your branch administrator and password reset queue have been notified.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

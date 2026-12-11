import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import {
  type AuthContext,
  hasPermission,
  loadAuthContextBySessionToken,
} from "@/lib/permissions-core";

export * from "@/lib/permissions-core";

export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await auth();
  const tokenId = session?.user?.sessionTokenId;
  if (!tokenId) return null;
  return loadAuthContextBySessionToken(tokenId);
}

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new UnauthorizedError(
      "Your session has expired or been revoked. Please sign in again."
    );
  }
  return ctx;
}

export async function requirePermission(
  permissionCode: string,
  options?: {
    branchId?: string | null;
    auditOnDeny?: boolean;
  }
): Promise<AuthContext> {
  const ctx = await requireAuth();
  const allowed = hasPermission(ctx, permissionCode, options?.branchId);

  if (!allowed) {
    if (options?.auditOnDeny !== false) {
      await recordAuditLog({
        organizationId: ctx.organizationId,
        branchId: options?.branchId ?? ctx.activeBranchId,
        actorUserId: ctx.userId,
        action: "ACCESS_DENIED",
        entityType: "Authorization",
        summary: `Denied ${ctx.email} access to permission '${permissionCode}'`,
        metadata: {
          requiredPermission: permissionCode,
          requestedBranchId: options?.branchId ?? null,
        },
      }).catch(() => {});
    }
    throw new ForbiddenError(
      `Missing required permission (${permissionCode}) for this operation.`
    );
  }

  return ctx;
}

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateRoleSchema } from "@/modules/rbac/schemas";
import { deleteRole, updateRole } from "@/modules/rbac/service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("roles:edit");
    const body = await request.json();
    const parsed = updateRoleSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const role = await updateRole(ctx, id, parsed, meta);
    return NextResponse.json({ role });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("roles:delete");
    const meta = extractRequestMeta(request.headers);
    await deleteRole(ctx, id, meta);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}

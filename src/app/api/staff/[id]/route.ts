import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateUserSchema } from "@/modules/users/schemas";
import { getUserDetail, updateUser } from "@/modules/users/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("users:view");
    const user = await getUserDetail(ctx, id);
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("users:edit");
    const body = await request.json();
    const parsed = updateUserSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const user = await updateUser(ctx, id, parsed, meta);
    return NextResponse.json({
      user: {
        id: user.id,
        employeeCode: user.employeeCode,
        email: user.email,
        status: user.status,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createRoleSchema } from "@/modules/rbac/schemas";
import { createRole, listRolesAndPermissions } from "@/modules/rbac/service";

export async function GET() {
  try {
    const ctx = await requirePermission("roles:view");
    const data = await listRolesAndPermissions(ctx);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("roles:create");
    const body = await request.json();
    const parsed = createRoleSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const role = await createRole(ctx, parsed, meta);
    return NextResponse.json({ role }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

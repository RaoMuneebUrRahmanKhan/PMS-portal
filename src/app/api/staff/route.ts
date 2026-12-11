import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createUserSchema } from "@/modules/users/schemas";
import { createUser, listUsers } from "@/modules/users/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("users:view");
    const { searchParams } = new URL(request.url);
    const users = await listUsers(ctx, {
      search: searchParams.get("search") ?? undefined,
      status:
        (searchParams.get("status") as "ALL" | "ACTIVE" | "INACTIVE" | "SUSPENDED") ??
        "ALL",
      branchId: searchParams.get("branchId") ?? undefined,
      roleId: searchParams.get("roleId") ?? undefined,
    });
    return NextResponse.json({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("users:create");
    const body = await request.json();
    const parsed = createUserSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const user = await createUser(ctx, parsed, meta);
    return NextResponse.json(
      {
        user: {
          id: user.id,
          employeeCode: user.employeeCode,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          status: user.status,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

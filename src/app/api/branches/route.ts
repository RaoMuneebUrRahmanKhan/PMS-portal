import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createBranchSchema } from "@/modules/branches/schemas";
import { createBranch, listBranches } from "@/modules/branches/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("branches:view");
    const { searchParams } = new URL(request.url);
    const branches = await listBranches(ctx, {
      search: searchParams.get("search") ?? undefined,
      city: searchParams.get("city") ?? undefined,
      status: (searchParams.get("status") as "ALL" | "ACTIVE" | "INACTIVE") ?? "ALL",
      type:
        (searchParams.get("type") as "ALL" | "MAIN" | "CLINIC" | "SATELLITE") ??
        "ALL",
    });
    return NextResponse.json({ branches });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("branches:create");
    const body = await request.json();
    const parsed = createBranchSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const branch = await createBranch(ctx, parsed, meta);
    return NextResponse.json({ branch }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

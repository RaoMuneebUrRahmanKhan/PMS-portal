import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateBranchSchema } from "@/modules/branches/schemas";
import { getBranchById, updateBranch } from "@/modules/branches/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("branches:view", { branchId: id });
    const branch = await getBranchById(ctx, id);
    return NextResponse.json({ branch });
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
    const ctx = await requirePermission("branches:edit", { branchId: id });
    const body = await request.json();
    const parsed = updateBranchSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const branch = await updateBranch(ctx, id, parsed, meta);
    return NextResponse.json({ branch });
  } catch (error) {
    return handleApiError(error);
  }
}

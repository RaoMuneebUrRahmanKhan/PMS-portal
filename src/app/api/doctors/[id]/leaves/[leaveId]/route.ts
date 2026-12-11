import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { cancelDoctorLeave } from "@/modules/doctors/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; leaveId: string }> }
) {
  try {
    const { id, leaveId } = await context.params;
    const ctx = await requirePermission("doctors:manage");
    const meta = extractRequestMeta(request.headers);
    const leave = await cancelDoctorLeave(ctx, id, leaveId, meta);
    return NextResponse.json({ leave });
  } catch (error) {
    return handleApiError(error);
  }
}

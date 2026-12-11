import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { upsertSchedulesSchema } from "@/modules/doctors/schemas";
import { saveDoctorBranchSchedules } from "@/modules/doctors/service";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("doctors:manage");
    const body = await request.json();
    const parsed = upsertSchedulesSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const schedules = await saveDoctorBranchSchedules(ctx, id, parsed, meta);
    return NextResponse.json({ schedules });
  } catch (error) {
    return handleApiError(error);
  }
}

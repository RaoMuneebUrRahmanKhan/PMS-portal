import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createDoctorLeaveSchema } from "@/modules/doctors/schemas";
import { createDoctorLeave } from "@/modules/doctors/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("doctors:manage");
    const body = await request.json();
    const parsed = createDoctorLeaveSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const leave = await createDoctorLeave(ctx, id, parsed, meta);
    return NextResponse.json({ leave }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

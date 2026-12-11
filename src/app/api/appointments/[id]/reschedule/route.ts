import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { rescheduleAppointmentSchema } from "@/modules/appointments/schemas";
import { rescheduleAppointment } from "@/modules/appointments/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("appointments:edit");
    const body = await request.json();
    const parsed = rescheduleAppointmentSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const appointment = await rescheduleAppointment(ctx, id, parsed, meta);
    return NextResponse.json({ appointment });
  } catch (error) {
    return handleApiError(error);
  }
}

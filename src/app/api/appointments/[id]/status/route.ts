import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateAppointmentStatusSchema } from "@/modules/appointments/schemas";
import { transitionAppointmentStatus } from "@/modules/appointments/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateAppointmentStatusSchema.parse(body);

    const requiredPerm =
      parsed.status === "CANCELLED"
        ? "appointments:delete"
        : "appointments:manage";
    const ctx = await requirePermission(requiredPerm);
    const meta = extractRequestMeta(request.headers);
    const appointment = await transitionAppointmentStatus(ctx, id, parsed, meta);
    return NextResponse.json({ appointment });
  } catch (error) {
    return handleApiError(error);
  }
}

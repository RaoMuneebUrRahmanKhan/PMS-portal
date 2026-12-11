import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateAppointmentNotesSchema } from "@/modules/appointments/schemas";
import {
  getAppointmentById,
  updateAppointmentNotes,
} from "@/modules/appointments/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("appointments:view");
    const appointment = await getAppointmentById(ctx, id);
    return NextResponse.json({ appointment });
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
    const ctx = await requirePermission("appointments:edit");
    const body = await request.json();
    const parsed = updateAppointmentNotesSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const appointment = await updateAppointmentNotes(ctx, id, parsed, meta);
    return NextResponse.json({ appointment });
  } catch (error) {
    return handleApiError(error);
  }
}

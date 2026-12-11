import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { handleApiError, ValidationError } from "@/lib/errors";
import { getAvailableSlots } from "@/modules/appointments/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("appointments:view");
    const { searchParams } = new URL(request.url);
    const doctorId = searchParams.get("doctorId") ?? "";
    const branchId = searchParams.get("branchId") ?? "";
    const date = searchParams.get("date") ?? "";
    const durationParam = searchParams.get("durationMinutes");
    const excludeAppointmentId =
      searchParams.get("excludeAppointmentId") ?? undefined;

    if (!doctorId || !branchId || !date) {
      throw new ValidationError("doctorId, branchId, and date are required.");
    }

    const result = await getAvailableSlots(ctx, {
      doctorId,
      branchId,
      date,
      durationMinutes: durationParam ? Number(durationParam) : undefined,
      excludeAppointmentId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

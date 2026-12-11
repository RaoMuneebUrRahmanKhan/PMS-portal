import { NextResponse } from "next/server";
import type { AppointmentStatus, AppointmentTypeCode } from "@prisma/client";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createAppointmentSchema } from "@/modules/appointments/schemas";
import {
  createAppointment,
  listAppointments,
} from "@/modules/appointments/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("appointments:view");
    const { searchParams } = new URL(request.url);
    const appointments = await listAppointments(ctx, {
      branchId: searchParams.get("branchId") ?? undefined,
      doctorId: searchParams.get("doctorId") ?? undefined,
      patientId: searchParams.get("patientId") ?? undefined,
      status: (searchParams.get("status") as AppointmentStatus | "ALL") ?? "ALL",
      type: (searchParams.get("type") as AppointmentTypeCode | "ALL") ?? "ALL",
      from: searchParams.get("from") ?? undefined,
      to: searchParams.get("to") ?? undefined,
      search: searchParams.get("search") ?? undefined,
    });
    return NextResponse.json({ appointments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("appointments:create");
    const body = await request.json();
    const parsed = createAppointmentSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const appointment = await createAppointment(ctx, parsed, meta);
    return NextResponse.json({ appointment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

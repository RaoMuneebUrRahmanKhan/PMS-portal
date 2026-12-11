import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateDoctorSchema } from "@/modules/doctors/schemas";
import { getDoctorById, updateDoctor } from "@/modules/doctors/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("doctors:view");
    const doctor = await getDoctorById(ctx, id);
    return NextResponse.json({ doctor });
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
    const ctx = await requirePermission("doctors:edit");
    const body = await request.json();
    const parsed = updateDoctorSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const doctor = await updateDoctor(ctx, id, parsed, meta);
    return NextResponse.json({ doctor });
  } catch (error) {
    return handleApiError(error);
  }
}

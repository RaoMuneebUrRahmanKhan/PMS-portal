import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updatePatientSchema } from "@/modules/patients/schemas";
import { getPatientById, updatePatient } from "@/modules/patients/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("patients:view");
    const patient = await getPatientById(ctx, id);
    return NextResponse.json({ patient });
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
    const ctx = await requirePermission("patients:edit");
    const body = await request.json();
    const parsed = updatePatientSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const patient = await updatePatient(ctx, id, parsed, meta);
    return NextResponse.json({ patient });
  } catch (error) {
    return handleApiError(error);
  }
}

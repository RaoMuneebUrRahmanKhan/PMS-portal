import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { handleApiError } from "@/lib/errors";
import { checkDuplicatesSchema } from "@/modules/patients/schemas";
import { findDuplicatePatients } from "@/modules/patients/service";

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("patients:view");
    const body = await request.json();
    const parsed = checkDuplicatesSchema.parse(body);
    const matches = await findDuplicatePatients(
      ctx.organizationId,
      {
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        dateOfBirth: parsed.dateOfBirth,
        phone: parsed.phone,
        email: parsed.email,
      },
      {
        excludePatientId: parsed.excludePatientId,
        rules: parsed.rules,
      }
    );
    return NextResponse.json({
      matches,
      hasExactDuplicate: matches.some((m) => m.severity === "EXACT"),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

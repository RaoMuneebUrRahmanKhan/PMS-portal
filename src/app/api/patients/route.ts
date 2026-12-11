import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createPatientSchema } from "@/modules/patients/schemas";
import { createPatient, listPatients } from "@/modules/patients/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("patients:view");
    const { searchParams } = new URL(request.url);
    const data = await listPatients(ctx, {
      search: searchParams.get("search") ?? undefined,
      status: (searchParams.get("status") as "ALL" | "ACTIVE" | "INACTIVE") ?? "ALL",
      gender:
        (searchParams.get("gender") as
          | "ALL"
          | "MALE"
          | "FEMALE"
          | "OTHER"
          | "PREFER_NOT_TO_SAY") ?? "ALL",
      branchId: searchParams.get("branchId") ?? undefined,
      scope:
        (searchParams.get("scope") as "ORGANIZATION" | "ACTIVE_BRANCH") ??
        "ORGANIZATION",
      registeredFrom: searchParams.get("registeredFrom") ?? undefined,
      registeredTo: searchParams.get("registeredTo") ?? undefined,
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 15),
    });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("patients:create");
    const body = await request.json();
    const parsed = createPatientSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const patient = await createPatient(ctx, parsed, meta);
    return NextResponse.json({ patient }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

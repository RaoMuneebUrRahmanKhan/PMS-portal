import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { createDoctorSchema } from "@/modules/doctors/schemas";
import { createDoctor, listDoctors } from "@/modules/doctors/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("doctors:view");
    const { searchParams } = new URL(request.url);
    const doctors = await listDoctors(ctx, {
      search: searchParams.get("search") ?? undefined,
      branchId: searchParams.get("branchId") ?? undefined,
      specialization: searchParams.get("specialization") ?? undefined,
      status:
        (searchParams.get("status") as "ALL" | "ACTIVE" | "INACTIVE" | "ON_LEAVE") ??
        "ALL",
    });
    return NextResponse.json({ doctors });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePermission("doctors:create");
    const body = await request.json();
    const parsed = createDoctorSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const doctor = await createDoctor(ctx, parsed, meta);
    return NextResponse.json({ doctor }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

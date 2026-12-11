import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { handleApiError } from "@/lib/errors";
import { getDashboardOverview } from "@/modules/dashboard/service";

export async function GET() {
  try {
    const ctx = await requirePermission("dashboard:view");
    const overview = await getDashboardOverview(ctx);
    return NextResponse.json(overview);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { handleApiError } from "@/lib/errors";
import { listLoginHistory } from "@/modules/audit/service";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission("audit_logs:view");
    const { searchParams } = new URL(request.url);
    const items = await listLoginHistory(ctx, {
      search: searchParams.get("search") ?? undefined,
      status:
        (searchParams.get("status") as "ALL" | "SUCCESS" | "FAILED") ?? "ALL",
      limit: Number(searchParams.get("limit") ?? 50),
    });
    return NextResponse.json({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

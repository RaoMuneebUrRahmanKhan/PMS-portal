import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { handleApiError } from "@/lib/errors";
import { exportAuditLogsCsv, listAuditLogs } from "@/modules/audit/service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format");

    const filters = {
      search: searchParams.get("search") ?? undefined,
      action: searchParams.get("action") ?? undefined,
      entityType: searchParams.get("entityType") ?? undefined,
      branchId: searchParams.get("branchId") ?? undefined,
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 25),
    };

    if (format === "csv") {
      const ctx = await requirePermission("audit_logs:export");
      const csv = await exportAuditLogsCsv(ctx, filters);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="davinci-audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    const ctx = await requirePermission("audit_logs:view");
    const result = await listAuditLogs(ctx, filters);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

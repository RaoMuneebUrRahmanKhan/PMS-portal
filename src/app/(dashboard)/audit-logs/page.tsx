import { requireAuth, hasPermission } from "@/lib/permissions";
import { listAuditLogs, listLoginHistory } from "@/modules/audit/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { AuditViewer } from "@/modules/audit/components/audit-viewer";

export const metadata = {
  title: "Audit Logs",
};

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "audit_logs:view")) {
    return <AccessDenied requiredPermission="audit_logs:view" />;
  }

  const [audit, logins] = await Promise.all([
    listAuditLogs(ctx, { page: 1, pageSize: 25 }),
    listLoginHistory(ctx, { limit: 50 }),
  ]);

  return (
    <AuditViewer
      initialAudit={audit}
      initialLogins={logins}
      canExport={hasPermission(ctx, "audit_logs:export")}
    />
  );
}

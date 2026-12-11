import Link from "next/link";
import { ArrowLeft, Building2, MapPin, Phone, Mail, Clock, Users, ScrollText } from "lucide-react";
import { requireAuth, hasPermission, canAccessBranch } from "@/lib/permissions";
import { getBranchById } from "@/modules/branches/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuth();

  if (!hasPermission(ctx, "branches:view") || !canAccessBranch(ctx, id)) {
    return (
      <AccessDenied
        requiredPermission="branches:view"
        message="You are not authorized to inspect this branch's operational records."
      />
    );
  }

  const branch = await getBranchById(ctx, id);
  const operatingHours = (branch.operatingHours ?? {}) as Record<string, string>;

  return (
    <div className="space-y-6">
      <PageHeader
        title={branch.name}
        description={`${branch.address}, ${branch.city}, ${branch.country}`}
        badge={
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="font-mono">
              {branch.code}
            </Badge>
            {branch.isHeadquarters && <Badge variant="info">Headquarters</Badge>}
            <Badge variant={branch.isActive ? "success" : "secondary"}>
              {branch.isActive ? "Active" : "Inactive"}
            </Badge>
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/branches">
              <ArrowLeft className="h-4 w-4" />
              Back to Branches
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-teal-700" />
              Assigned Branch Staff ({branch.userBranches.length})
            </CardTitle>
            <CardDescription>
              Doctors and clinic staff authorized to work in {branch.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {branch.userBranches.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Users}
                  title="No staff assigned yet"
                  description="Assign doctors, receptionists, or branch managers from Staff Management."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Staff Member</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Assignment</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branch.userBranches.map((ub) => {
                    const uniqueRoles = Array.from(
                      new Map(ub.user.userRoles.map((ur) => [ur.role.id, ur.role])).values()
                    );
                    return (
                      <TableRow key={ub.id}>
                        <TableCell>
                          <div className="font-medium text-slate-900">
                            {ub.user.firstName} {ub.user.lastName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {ub.user.employeeCode} · {ub.user.email}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {uniqueRoles.map((r) => (
                              <Badge key={r.id} variant="outline" className="text-[11px]">
                                {r.name}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={ub.isPrimary ? "info" : "secondary"}>
                            {ub.isPrimary ? "Primary" : "Secondary"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              ub.user.status === "ACTIVE"
                                ? "success"
                                : ub.user.status === "SUSPENDED"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {ub.user.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-teal-700" />
                Location & Contact
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5 text-slate-700">
                <MapPin className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                <span>
                  {branch.address}, {branch.city}
                  {branch.state ? `, ${branch.state}` : ""}{" "}
                  {branch.postalCode ?? ""}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                <span>{branch.phone ?? "Not configured"}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                <span>{branch.email ?? "Not configured"}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Clock className="h-4 w-4 text-slate-400 shrink-0" />
                <span>Timezone: {branch.timezone}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Operating Hours</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {Object.keys(operatingHours).length === 0 ? (
                <p className="text-muted-foreground">Default clinic schedule applies.</p>
              ) : (
                Object.entries(operatingHours).map(([day, hours]) => (
                  <div key={day} className="flex items-center justify-between py-1 border-b last:border-0">
                    <span className="capitalize font-medium text-slate-700">{day}</span>
                    <span className="text-muted-foreground font-mono">{hours}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-teal-700" />
            Recent Branch Audit Events
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {branch.auditLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No branch audit records yet.</p>
          ) : (
            branch.auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-900">{log.summary}</div>
                  <div className="text-muted-foreground">
                    <span className="font-mono text-teal-700">{log.action}</span>
                    {log.actor && ` · by ${log.actor.firstName} ${log.actor.lastName}`}
                  </div>
                </div>
                <span className="text-muted-foreground whitespace-nowrap">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

import Link from "next/link";
import {
  Building2,
  Users,
  ShieldCheck,
  Activity,
  ArrowUpRight,
  Globe,
  CheckCircle2,
  Clock,
  ScrollText,
  UserRound,
  Stethoscope,
  CalendarDays,
} from "lucide-react";
import { requireAuth, hasPermission } from "@/lib/permissions";
import { getDashboardOverview } from "@/modules/dashboard/service";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { StaffRoleChart } from "@/modules/dashboard/components/staff-role-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRelativeTime } from "@/lib/utils";

export const metadata = {
  title: "Dashboard",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await requireAuth();
  const data = await getDashboardOverview(ctx);

  const canManageBranches = hasPermission(ctx, "branches:view");
  const canManageStaff = hasPermission(ctx, "users:view");
  const canViewAudit = hasPermission(ctx, "audit_logs:view");

  const scopeBadge = data.scope.activeBranch ? (
    <Badge variant="info" className="gap-1.5">
      <Building2 className="h-3 w-3" />
      {data.scope.activeBranch.name} ({data.scope.activeBranch.code})
    </Badge>
  ) : (
    <Badge variant="info" className="gap-1.5">
      <Globe className="h-3 w-3" />
      Consolidated · All Branches
    </Badge>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${ctx.firstName}`}
        description="Live operational snapshot across your authorized DaVinci Dental branches, staff governance, and security audit trail."
        badge={scopeBadge}
        actions={
          <div className="flex items-center gap-2">
            {canManageBranches && (
              <Button asChild variant="outline" size="sm">
                <Link href="/branches">
                  <Building2 className="h-4 w-4" />
                  Manage Branches
                </Link>
              </Button>
            )}
            {canManageStaff && (
              <Button asChild size="sm">
                <Link href="/staff">
                  <Users className="h-4 w-4" />
                  Manage Staff
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* Phase 2 Clinical Operations KPI Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Registered Patients"
          value={data.kpis.totalPatients}
          subtitle="Centralized across all DaVinci branches"
          icon={UserRound}
          tone="teal"
        />
        <StatCard
          title="Active Dental Doctors"
          value={data.kpis.activeDoctors}
          subtitle="Assigned & scheduled in current scope"
          icon={Stethoscope}
          tone="blue"
        />
        <StatCard
          title="Today's Appointments"
          value={data.kpis.todaysAppointments}
          subtitle="Scheduled, confirmed & in-progress today"
          icon={CalendarDays}
          tone="emerald"
        />
      </div>

      {/* Phase 1 Platform Governance KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Authorized Branches"
          value={data.kpis.activeBranches}
          subtitle={`${data.kpis.totalBranches} total in current scope`}
          icon={Building2}
          tone="teal"
        />
        <StatCard
          title="Active Staff Accounts"
          value={data.kpis.activeStaff}
          subtitle={`${data.kpis.inactiveStaff} inactive / suspended`}
          icon={Users}
          tone="blue"
        />
        <StatCard
          title="Active Sessions"
          value={data.kpis.activeSessions}
          subtitle={`${data.kpis.recentLoginsSuccess} logins · ${data.kpis.recentLoginsFailed} failed (7d)`}
          icon={Activity}
          tone="emerald"
        />
        <StatCard
          title="RBAC Governance"
          value={`${data.kpis.rolesCount} Roles`}
          subtitle={`${data.kpis.permissionsCount} granular permissions active`}
          icon={ShieldCheck}
          tone="slate"
        />
      </div>

      {/* Main Analytics + Audit Grid */}
      <div className="grid gap-6 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Staff Distribution by Role</CardTitle>
              <CardDescription className="mt-1">
                Active clinical and administrative personnel in current branch scope
              </CardDescription>
            </div>
            {hasPermission(ctx, "roles:view") && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/roles">
                  Matrix
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <StaffRoleChart data={data.staffByRole} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Audit Activity</CardTitle>
              <CardDescription className="mt-1">
                Security, branch, and account mutations
              </CardDescription>
            </div>
            {canViewAudit && (
              <Button asChild variant="ghost" size="sm">
                <Link href="/audit-logs">
                  View all
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {data.recentAuditLogs.length === 0 ? (
              <EmptyState
                icon={ScrollText}
                title="No audit events yet"
                description="Branch and staff actions recorded in this scope will appear here in real time."
              />
            ) : (
              <div className="space-y-3">
                {data.recentAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border/60 bg-slate-50/50 p-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-medium text-slate-900 leading-snug">
                        {log.summary}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono">
                          {log.action}
                        </Badge>
                        {log.branch && (
                          <span className="text-teal-700 font-medium">
                            {log.branch.code}
                          </span>
                        )}
                        {log.actor && (
                          <span>
                            · {log.actor.firstName} {log.actor.lastName}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0 whitespace-nowrap">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Branches Overview + Phase Roadmap */}
      <div className="grid gap-6 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Clinic Branches Overview</CardTitle>
              <CardDescription className="mt-1">
                Live operational clinics accessible under your account
              </CardDescription>
            </div>
            {canManageBranches && (
              <Button asChild variant="outline" size="sm">
                <Link href="/branches">All Branches</Link>
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {data.branches.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Building2}
                  title="No branches in current view"
                  description="Contact your Super Admin to assign clinic branches to your account."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Branch</TableHead>
                    <TableHead>City</TableHead>
                    <TableHead>Assigned Staff</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.branches.map((branch) => (
                    <TableRow key={branch.id}>
                      <TableCell>
                        <div className="font-medium text-slate-900 flex items-center gap-2">
                          <span>{branch.name}</span>
                          {branch.isHeadquarters && (
                            <Badge variant="info" className="text-[10px]">
                              HQ
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs font-mono text-muted-foreground">
                          {branch.code}
                        </div>
                      </TableCell>
                      <TableCell className="text-slate-600">{branch.city}</TableCell>
                      <TableCell>
                        <span className="font-medium text-slate-900">
                          {branch.staffCount}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={branch.isActive ? "success" : "secondary"}>
                          {branch.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {canManageBranches ? (
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/branches/${branch.id}`}>
                              Inspect
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>DaVinci PMS Rollout Roadmap</CardTitle>
            <CardDescription>
              Modular monolith architecture status across planned phases
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              {
                phase: "Phase 1",
                name: "Foundation, Multi-Branch, Auth & RBAC",
                status: "LIVE",
              },
              {
                phase: "Phase 2",
                name: "Patients, Doctors & Appointment Calendar",
                status: "LIVE",
              },
              {
                phase: "Phase 3",
                name: "Dental EMR, Interactive Odontogram & Plans",
                status: "NEXT",
              },
              {
                phase: "Phase 4",
                name: "Dental Laboratory Orders & Vendors",
                status: "PLANNED",
              },
              {
                phase: "Phase 5",
                name: "Pharmacy Dispensing & Branch Inventory",
                status: "PLANNED",
              },
              {
                phase: "Phase 6–7",
                name: "Billing, Finance, Analytics & Automation",
                status: "PLANNED",
              },
            ].map((item) => (
              <div
                key={item.phase}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.status === "LIVE" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Clock className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">
                      {item.phase}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {item.name}
                    </div>
                  </div>
                </div>
                <Badge
                  variant={
                    item.status === "LIVE"
                      ? "success"
                      : item.status === "NEXT"
                        ? "info"
                        : "secondary"
                  }
                  className="shrink-0 text-[10px]"
                >
                  {item.status}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import {
  ScrollText,
  Search,
  Download,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Loader2,
  ChevronLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { formatDateTime } from "@/lib/utils";

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  previousValues: unknown;
  newValues: unknown;
  metadata: unknown;
  ipAddress: string | null;
  createdAt: string | Date;
  actor: {
    id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  branch: { id: string; code: string; name: string } | null;
}

interface LoginHistoryItem {
  id: string;
  email: string;
  success: boolean;
  failureReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string | Date;
  user: {
    employeeCode: string;
    firstName: string;
    lastName: string;
  } | null;
}

interface AuditViewerProps {
  initialAudit: {
    items: AuditItem[];
    total: number;
    page: number;
    totalPages: number;
    availableActions: string[];
    availableEntityTypes: string[];
  };
  initialLogins: LoginHistoryItem[];
  canExport: boolean;
}

export function AuditViewer({
  initialAudit,
  initialLogins,
  canExport,
}: AuditViewerProps) {
  const [auditData, setAuditData] = React.useState(initialAudit);
  const [logins, setLogins] = React.useState(initialLogins);
  const [search, setSearch] = React.useState("");
  const [actionFilter, setActionFilter] = React.useState("ALL");
  const [entityFilter, setEntityFilter] = React.useState("ALL");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  const [loginStatus, setLoginStatus] = React.useState("ALL");
  const [loginSearch, setLoginSearch] = React.useState("");

  async function fetchAuditLogs(nextPage = 1) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: "25",
      });
      if (search.trim()) params.set("search", search.trim());
      if (actionFilter !== "ALL") params.set("action", actionFilter);
      if (entityFilter !== "ALL") params.set("entityType", entityFilter);

      const res = await fetch(`/api/audit-logs?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Failed to load audit logs");
      setAuditData(data);
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }

  async function fetchLogins(status = loginStatus, q = loginSearch) {
    const params = new URLSearchParams();
    if (status !== "ALL") params.set("status", status);
    if (q.trim()) params.set("search", q.trim());
    const res = await fetch(`/api/login-history?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (res.ok) setLogins(data.items);
  }

  function handleExportCsv() {
    const params = new URLSearchParams({ format: "csv" });
    if (search.trim()) params.set("search", search.trim());
    if (actionFilter !== "ALL") params.set("action", actionFilter);
    if (entityFilter !== "ALL") params.set("entityType", entityFilter);
    window.location.href = `/api/audit-logs?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs & Security Trail"
        description="Immutable activity history for branch changes, staff governance, role updates, access denials, and authentication events."
        badge={<Badge variant="info">{auditData.total} Recorded Events</Badge>}
        actions={
          canExport && (
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          )
        }
      />

      <Tabs defaultValue="audit">
        <TabsList>
          <TabsTrigger value="audit">System Audit Trail</TabsTrigger>
          <TabsTrigger value="logins">Login History ({logins.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="audit" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchAuditLogs(1);
                }}
                className="flex flex-col gap-3 lg:flex-row lg:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search summary, actor email, or action..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Select value={actionFilter} onValueChange={setActionFilter}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Action" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Actions</SelectItem>
                      {auditData.availableActions.map((a) => (
                        <SelectItem key={a} value={a}>
                          {a}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={entityFilter} onValueChange={setEntityFilter}>
                    <SelectTrigger className="w-[160px]">
                      <SelectValue placeholder="Entity" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Entities</SelectItem>
                      {auditData.availableEntityTypes.map((et) => (
                        <SelectItem key={et} value={et}>
                          {et}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="submit" disabled={loading}>
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Apply
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {error ? (
            <ErrorState message={error} onRetry={() => fetchAuditLogs(page)} />
          ) : auditData.items.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title="No audit events match your filters"
              description="Adjust your search criteria or switch branch scope to view additional activity."
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8" />
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Summary</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Branch</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {auditData.items.map((item) => {
                      const isExpanded = expandedId === item.id;
                      const hasDiff = Boolean(
                        item.previousValues || item.newValues || item.metadata
                      );
                      return (
                        <React.Fragment key={item.id}>
                          <TableRow
                            className={hasDiff ? "cursor-pointer" : undefined}
                            onClick={() =>
                              hasDiff &&
                              setExpandedId(isExpanded ? null : item.id)
                            }
                          >
                            <TableCell className="pr-0">
                              {hasDiff ? (
                                isExpanded ? (
                                  <ChevronDown className="h-4 w-4 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-slate-400" />
                                )
                              ) : null}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {formatDateTime(item.createdAt)}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  item.action.includes("DENIED") ||
                                  item.action.includes("FAILED") ||
                                  item.action.includes("BLOCKED")
                                    ? "destructive"
                                    : item.action.includes("CREATED") ||
                                        item.action.includes("SUCCESS")
                                      ? "success"
                                      : "outline"
                                }
                                className="font-mono text-[10px]"
                              >
                                {item.action}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs font-medium text-slate-900 max-w-md">
                              {item.summary}
                            </TableCell>
                            <TableCell className="text-xs">
                              {item.actor ? (
                                <div>
                                  <div className="font-medium text-slate-800">
                                    {item.actor.firstName} {item.actor.lastName}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {item.actor.email}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">System</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="font-mono text-[10px]">
                                {item.branch?.code ?? "ORG"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                          {isExpanded && hasDiff && (
                            <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                              <TableCell colSpan={6} className="p-4">
                                <div className="grid gap-3 md:grid-cols-2 text-xs">
                                  {item.previousValues ? (
                                    <div className="rounded-lg border bg-white p-3">
                                      <div className="font-semibold text-slate-700 mb-1.5">
                                        Previous Values
                                      </div>
                                      <pre className="overflow-x-auto font-mono text-[11px] text-slate-600">
                                        {JSON.stringify(item.previousValues, null, 2)}
                                      </pre>
                                    </div>
                                  ) : null}
                                  {item.newValues ? (
                                    <div className="rounded-lg border bg-white p-3">
                                      <div className="font-semibold text-teal-800 mb-1.5">
                                        New Values
                                      </div>
                                      <pre className="overflow-x-auto font-mono text-[11px] text-slate-600">
                                        {JSON.stringify(item.newValues, null, 2)}
                                      </pre>
                                    </div>
                                  ) : null}
                                  {item.metadata ? (
                                    <div className="rounded-lg border bg-white p-3 md:col-span-2">
                                      <div className="font-semibold text-slate-700 mb-1.5">
                                        Metadata
                                      </div>
                                      <pre className="overflow-x-auto font-mono text-[11px] text-slate-600">
                                        {JSON.stringify(item.metadata, null, 2)}
                                      </pre>
                                    </div>
                                  ) : null}
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>

                <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
                  <span>
                    Page {auditData.page} of {auditData.totalPages} ({auditData.total} events)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || loading}
                      onClick={() => fetchAuditLogs(page - 1)}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= auditData.totalPages || loading}
                      onClick={() => fetchAuditLogs(page + 1)}
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="logins" className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Filter login attempts by email..."
                  value={loginSearch}
                  onChange={(e) => {
                    setLoginSearch(e.target.value);
                    fetchLogins(loginStatus, e.target.value);
                  }}
                  className="pl-9"
                />
              </div>
              <Select
                value={loginStatus}
                onValueChange={(v) => {
                  setLoginStatus(v);
                  fetchLogins(v, loginSearch);
                }}
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Attempts</SelectItem>
                  <SelectItem value="SUCCESS">Successful</SelectItem>
                  <SelectItem value="FAILED">Failed / Blocked</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {logins.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title="No login records yet"
              description="Staff sign-in successes and failed authentication attempts will be logged here automatically."
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead>Outcome</TableHead>
                      <TableHead>IP Address</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logins.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(entry.createdAt)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-slate-900">
                            {entry.user
                              ? `${entry.user.firstName} ${entry.user.lastName} (${entry.user.employeeCode})`
                              : "Unrecognized Email"}
                          </div>
                          <div className="text-muted-foreground">{entry.email}</div>
                        </TableCell>
                        <TableCell>
                          {entry.success ? (
                            <Badge variant="success" className="gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Success
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <XCircle className="h-3 w-3" />
                              {entry.failureReason ?? "Failed"}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {entry.ipAddress ?? "127.0.0.1"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

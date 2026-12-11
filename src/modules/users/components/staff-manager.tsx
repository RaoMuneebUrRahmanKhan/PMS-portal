"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { toast } from "sonner";
import {
  Users,
  Plus,
  Search,
  Pencil,
  Shield,
  Loader2,
  Eye,
  LogOut,
  Building2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatDateTime, formatRelativeTime } from "@/lib/utils";

export interface StaffListItem {
  id: string;
  employeeCode: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string | null;
  jobTitle: string | null;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  allBranchesAccess: boolean;
  branches: { id: string; code: string; name: string; city: string; isPrimary: boolean }[];
  roles: { id: string; code: string; name: string; scope: string }[];
  activeSessionsCount: number;
  lastLoginAt: string | Date | null;
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
  city: string;
}

interface RoleOption {
  id: string;
  code: string;
  name: string;
  scope: string;
}

interface StaffDetailData extends StaffListItem {
  sessions: {
    id: string;
    activeBranch: { code: string; name: string } | null;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
    isCurrent: boolean;
    isActive: boolean;
  }[];
  loginHistory: {
    id: string;
    success: boolean;
    failureReason: string | null;
    ipAddress: string | null;
    createdAt: string;
  }[];
}

interface StaffManagerProps {
  initialUsers: StaffListItem[];
  branchOptions: BranchOption[];
  roleOptions: RoleOption[];
  canCreate: boolean;
  canEdit: boolean;
  isSuperAdmin: boolean;
}

export function StaffManager({
  initialUsers,
  branchOptions,
  roleOptions,
  canCreate,
  canEdit,
  isSuperAdmin,
}: StaffManagerProps) {
  const router = useRouter();
  const [users, setUsers] = React.useState<StaffListItem[]>(initialUsers);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [branchFilter, setBranchFilter] = React.useState("ALL");
  const [roleFilter, setRoleFilter] = React.useState("ALL");
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Create/Edit modal state
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<StaffListItem | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [jobTitle, setJobTitle] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [status, setStatus] = React.useState<"ACTIVE" | "INACTIVE" | "SUSPENDED">("ACTIVE");
  const [roleId, setRoleId] = React.useState(roleOptions[0]?.id ?? "");
  const [branchIds, setBranchIds] = React.useState<string[]>(
    branchOptions[0] ? [branchOptions[0].id] : []
  );
  const [primaryBranchId, setPrimaryBranchId] = React.useState(
    branchOptions[0]?.id ?? ""
  );
  const [allBranchesAccess, setAllBranchesAccess] = React.useState(false);

  // Detail modal state
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailData, setDetailData] = React.useState<StaffDetailData | null>(null);

  React.useEffect(() => {
    setUsers(initialUsers);
  }, [initialUsers]);

  const assignableRoles = React.useMemo(
    () =>
      isSuperAdmin
        ? roleOptions
        : roleOptions.filter(
            (r) => r.code !== "SUPER_ADMIN" && r.scope !== "ORGANIZATION"
          ),
    [isSuperAdmin, roleOptions]
  );

  async function refreshUsers() {
    setLoadError(null);
    try {
      const res = await fetch("/api/staff", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Failed to load staff");
      setUsers(data.users);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load staff");
    }
  }

  function openCreate() {
    setEditingUser(null);
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setJobTitle("");
    setPassword("");
    setStatus("ACTIVE");
    setRoleId(assignableRoles[0]?.id ?? "");
    const defaultB = branchOptions[0]?.id ?? "";
    setBranchIds(defaultB ? [defaultB] : []);
    setPrimaryBranchId(defaultB);
    setAllBranchesAccess(false);
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(user: StaffListItem) {
    setEditingUser(user);
    setFirstName(user.firstName);
    setLastName(user.lastName);
    setEmail(user.email);
    setPhone(user.phone ?? "");
    setJobTitle(user.jobTitle ?? "");
    setPassword("");
    setStatus(user.status);
    setRoleId(user.roles[0]?.id ?? assignableRoles[0]?.id ?? "");
    const ids = user.branches.map((b) => b.id);
    setBranchIds(ids);
    const prim = user.branches.find((b) => b.isPrimary)?.id ?? ids[0] ?? "";
    setPrimaryBranchId(prim);
    setAllBranchesAccess(user.allBranchesAccess);
    setFormError(null);
    setFormOpen(true);
  }

  async function openDetail(userId: string) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await fetch(`/api/staff/${userId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Failed to load profile");
      setDetailData(data.user);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load details");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/revoke`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Revocation failed");
      toast.success("Session revoked immediately");
      if (detailData) {
        await openDetail(detailData.id);
      }
      await refreshUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not revoke session");
    }
  }

  function toggleBranchSelection(id: string) {
    setBranchIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      if (!next.includes(primaryBranchId)) {
        setPrimaryBranchId(next[0] ?? "");
      }
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (branchIds.length === 0) {
      setFormError("Please assign at least one clinic branch.");
      return;
    }
    setSubmitting(true);
    setFormError(null);

    try {
      const url = editingUser ? `/api/staff/${editingUser.id}` : "/api/staff";
      const method = editingUser ? "PATCH" : "POST";

      const payload = editingUser
        ? {
            firstName,
            lastName,
            phone,
            jobTitle,
            status,
            roleId,
            branchIds,
            primaryBranchId: primaryBranchId || branchIds[0],
            ...(isSuperAdmin ? { allBranchesAccess } : {}),
            ...(password.trim() ? { resetPassword: password } : {}),
          }
        : {
            firstName,
            lastName,
            email,
            phone,
            jobTitle,
            password,
            status,
            roleId,
            branchIds,
            primaryBranchId: primaryBranchId || branchIds[0],
            allBranchesAccess: isSuperAdmin ? allBranchesAccess : false,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Failed to save staff account");
      }

      toast.success(
        editingUser
          ? `Updated staff account for ${firstName} ${lastName}`
          : `Created staff account ${data.user.employeeCode}`
      );
      setFormOpen(false);
      await refreshUsers();
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save staff");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredData = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== "ALL" && u.status !== statusFilter) return false;
      if (
        branchFilter !== "ALL" &&
        !u.branches.some((b) => b.id === branchFilter)
      ) {
        return false;
      }
      if (roleFilter !== "ALL" && !u.roles.some((r) => r.id === roleFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employeeCode.toLowerCase().includes(q) ||
        (u.jobTitle ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter, branchFilter, roleFilter]);

  const columns = React.useMemo<ColumnDef<StaffListItem>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: "Staff Member",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div>
              <div className="font-medium text-slate-900">{u.fullName}</div>
              <div className="text-xs text-muted-foreground">
                <span className="font-mono text-slate-600">{u.employeeCode}</span> ·{" "}
                {u.email}
              </div>
              {u.jobTitle && (
                <div className="text-[11px] text-slate-500 mt-0.5">{u.jobTitle}</div>
              )}
            </div>
          );
        },
      },
      {
        id: "roles",
        header: "Role",
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.map((r) => (
              <Badge
                key={r.id}
                variant={r.code === "SUPER_ADMIN" ? "info" : "outline"}
                className="text-[11px]"
              >
                {r.name}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        id: "branches",
        header: "Branch Access",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex flex-wrap gap-1">
              {u.allBranchesAccess && (
                <Badge variant="info" className="text-[10px]">
                  All Branches
                </Badge>
              )}
              {u.branches.map((b) => (
                <Badge key={b.id} variant="secondary" className="text-[10px] font-mono">
                  {b.code}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const s = row.original.status;
          return (
            <Badge
              variant={
                s === "ACTIVE"
                  ? "success"
                  : s === "SUSPENDED"
                    ? "destructive"
                    : "secondary"
              }
            >
              {s}
            </Badge>
          );
        },
      },
      {
        accessorKey: "lastLoginAt",
        header: "Last Sign In",
        cell: ({ row }) => (
          <div className="text-xs text-slate-600">
            <div>{formatRelativeTime(row.original.lastLoginAt)}</div>
            <div className="text-[11px] text-muted-foreground">
              {row.original.activeSessionsCount} active session
              {row.original.activeSessionsCount === 1 ? "" : "s"}
            </div>
          </div>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => openDetail(row.original.id)}
              title="Inspect sessions & login history"
            >
              <Eye className="h-4 w-4" />
            </Button>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openEdit(row.original)}
                title="Edit staff account"
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canEdit]
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff & User Management"
        description="Provision clinic staff accounts, assign RBAC roles and branch permissions, monitor login history, and revoke active sessions."
        badge={
          <Badge variant="info">
            {users.filter((u) => u.status === "ACTIVE").length} Active Staff
          </Badge>
        }
        actions={
          canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Staff Member
            </Button>
          )
        }
      />

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, email, employee ID, or title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger className="w-[175px]">
                  <SelectValue placeholder="Branch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Authorized Branches</SelectItem>
                  {branchOptions.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Roles</SelectItem>
                  {roleOptions.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[135px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                  <SelectItem value="SUSPENDED">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      {loadError ? (
        <ErrorState message={loadError} onRetry={refreshUsers} />
      ) : filteredData.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching staff members"
          description="No staff accounts match your current filters or branch scope."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
                setBranchFilter("ALL");
                setRoleFilter("ALL");
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Staff Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingUser
                ? `Edit Staff — ${editingUser.fullName}`
                : "Create Staff Account"}
            </DialogTitle>
            <DialogDescription>
              Assign role permissions and explicit branch access. Deactivating an account immediately revokes all active sessions.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="staff-fn">First Name *</Label>
                <Input
                  id="staff-fn"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="staff-ln">Last Name *</Label>
                <Input
                  id="staff-ln"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="staff-email">Work Email *</Label>
                <Input
                  id="staff-email"
                  type="email"
                  required
                  disabled={Boolean(editingUser)}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="staff-phone">Phone</Label>
                <Input
                  id="staff-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="staff-title">Job Title</Label>
                <Input
                  id="staff-title"
                  placeholder="e.g. General Dentist"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="staff-status">Account Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) =>
                    setStatus(v as "ACTIVE" | "INACTIVE" | "SUSPENDED")
                  }
                >
                  <SelectTrigger id="staff-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                    <SelectItem value="SUSPENDED">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="staff-role">Assigned Role *</Label>
                <Select value={roleId} onValueChange={setRoleId}>
                  <SelectTrigger id="staff-role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignableRoles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="staff-pw">
                  {editingUser ? "Reset Password (Optional)" : "Initial Password *"}
                </Label>
                <Input
                  id="staff-pw"
                  type="password"
                  required={!editingUser}
                  placeholder="Min 8 chars, upper, lower, number"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {/* Branch Assignment */}
            <div className="space-y-2.5 rounded-xl border bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-teal-700" />
                  Authorized Branches *
                </Label>
                {isSuperAdmin && (
                  <div className="flex items-center gap-2">
                    <Switch
                      id="all-branches-toggle"
                      checked={allBranchesAccess}
                      onCheckedChange={setAllBranchesAccess}
                    />
                    <Label
                      htmlFor="all-branches-toggle"
                      className="text-xs font-normal cursor-pointer"
                    >
                      All Branches Access
                    </Label>
                  </div>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {branchOptions.map((b) => {
                  const checked = branchIds.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className="flex items-center gap-2.5 rounded-lg border bg-white px-3 py-2 text-xs cursor-pointer hover:border-teal-300"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleBranchSelection(b.id)}
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-900 truncate">
                          {b.name}
                        </span>
                        <span className="block font-mono text-[11px] text-muted-foreground">
                          {b.code} · {b.city}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              {branchIds.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <Label htmlFor="primary-branch" className="text-xs">
                    Primary / Default Branch
                  </Label>
                  <Select
                    value={primaryBranchId}
                    onValueChange={setPrimaryBranchId}
                  >
                    <SelectTrigger id="primary-branch" className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {branchOptions
                        .filter((b) => branchIds.includes(b.id))
                        .map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name} ({b.code})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingUser ? "Save Changes" : "Create Staff Account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Staff Detail / Sessions / Login History Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {detailData ? detailData.fullName : "Staff Account Details"}
            </DialogTitle>
            <DialogDescription>
              {detailData
                ? `${detailData.employeeCode} · ${detailData.email}`
                : "Loading session and security history..."}
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !detailData ? (
            <div className="py-10 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" />
                  Active & Recent Sessions
                </h4>
                {detailData.sessions.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-lg border p-3">
                    No recorded sessions for this account yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {detailData.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 flex items-center gap-1.5">
                            <span>
                              {s.activeBranch
                                ? `${s.activeBranch.name} (${s.activeBranch.code})`
                                : "All Branches"}
                            </span>
                            {s.isCurrent && <Badge variant="info">Current</Badge>}
                            {s.isActive ? (
                              <Badge variant="success">Active</Badge>
                            ) : (
                              <Badge variant="secondary">Revoked / Expired</Badge>
                            )}
                          </div>
                          <div className="text-muted-foreground truncate mt-0.5">
                            Created {formatDateTime(s.createdAt)} · IP:{" "}
                            {s.ipAddress ?? "Local"}
                          </div>
                        </div>
                        {s.isActive && canEdit && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRevokeSession(s.id)}
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Revoke
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Login History
                </h4>
                {detailData.loginHistory.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-lg border p-3">
                    No login attempts recorded yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {detailData.loginHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {h.success ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                          )}
                          <span className="font-medium text-slate-800">
                            {h.success
                              ? "Successful sign-in"
                              : `Failed (${h.failureReason ?? "ERROR"})`}
                          </span>
                        </div>
                        <span className="text-muted-foreground">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

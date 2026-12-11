"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ShieldCheck,
  Plus,
  Save,
  Trash2,
  Lock,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { PageHeader } from "@/components/shared/page-header";
import { cn } from "@/lib/utils";
import type { ModuleMetadata } from "@/lib/rbac-catalog";

interface RoleRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: "ORGANIZATION" | "BRANCH";
  isSystem: boolean;
  isActive: boolean;
  assignedUsersCount: number;
  permissionCodes: string[];
}

interface PermissionRecord {
  id: string;
  module: string;
  action: "VIEW" | "CREATE" | "EDIT" | "DELETE" | "EXPORT" | "MANAGE";
  code: string;
  description: string;
}

interface RolesManagerProps {
  initialRoles: RoleRecord[];
  permissions: PermissionRecord[];
  modules: ModuleMetadata[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

const ACTION_COLUMNS: PermissionRecord["action"][] = [
  "VIEW",
  "CREATE",
  "EDIT",
  "DELETE",
  "EXPORT",
  "MANAGE",
];

export function RolesManager({
  initialRoles,
  permissions,
  modules,
  canCreate,
  canEdit,
  canDelete,
}: RolesManagerProps) {
  const router = useRouter();
  const [roles, setRoles] = React.useState<RoleRecord[]>(initialRoles);
  const [selectedRoleId, setSelectedRoleId] = React.useState<string>(
    initialRoles[0]?.id ?? ""
  );
  const [draftPermissions, setDraftPermissions] = React.useState<Set<string>>(
    () => new Set(initialRoles[0]?.permissionCodes ?? [])
  );
  const [saving, setSaving] = React.useState(false);

  // Create custom role dialog
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newCode, setNewCode] = React.useState("");
  const [newName, setNewName] = React.useState("");
  const [newDesc, setNewDesc] = React.useState("");
  const [newScope, setNewScope] = React.useState<"BRANCH" | "ORGANIZATION">("BRANCH");
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const selectedRole = React.useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  React.useEffect(() => {
    if (selectedRole) {
      setDraftPermissions(new Set(selectedRole.permissionCodes));
    }
  }, [selectedRole]);

  const permissionLookup = React.useMemo(() => {
    const map = new Map<string, PermissionRecord>();
    for (const p of permissions) {
      map.set(`${p.module}:${p.action}`, p);
    }
    return map;
  }, [permissions]);

  const hasUnsavedChanges = React.useMemo(() => {
    if (!selectedRole) return false;
    if (draftPermissions.size !== selectedRole.permissionCodes.length) return true;
    return selectedRole.permissionCodes.some((c) => !draftPermissions.has(c));
  }, [draftPermissions, selectedRole]);

  function togglePerm(code: string) {
    if (!canEdit) return;
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function refreshRoles(selectId?: string) {
    const res = await fetch("/api/roles", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message ?? "Failed to reload roles");
    setRoles(data.roles);
    if (selectId) setSelectedRoleId(selectId);
  }

  async function handleSavePermissions() {
    if (!selectedRole) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/roles/${selectedRole.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          permissionCodes: Array.from(draftPermissions),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Save failed");
      toast.success(`Saved permissions for ${selectedRole.name}`);
      await refreshRoles(selectedRole.id);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update role");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newCode.trim().toUpperCase().replace(/\s+/g, "_"),
          name: newName.trim(),
          description: newDesc.trim(),
          scope: newScope,
          permissionCodes: ["dashboard:view"],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Create failed");
      toast.success(`Created role ${data.role.name}`);
      setCreateOpen(false);
      setNewCode("");
      setNewName("");
      setNewDesc("");
      await refreshRoles(data.role.id);
      router.refresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create role");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteRole() {
    if (!selectedRole || selectedRole.isSystem) return;
    try {
      const res = await fetch(`/api/roles/${selectedRole.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Delete failed");
      toast.success(`Deleted custom role ${selectedRole.name}`);
      await refreshRoles(roles[0]?.id);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete role");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Permissions"
        description="Manage DaVinci Dental RBAC roles and granular module-level permissions enforced server-side across every API and screen."
        badge={
          <Badge variant="info">
            {roles.length} Roles · {permissions.length} Permissions
          </Badge>
        }
        actions={
          canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Custom Role
            </Button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Role List */}
        <Card className="lg:col-span-4 h-fit">
          <CardHeader className="pb-3">
            <CardTitle>Clinic Roles</CardTitle>
            <CardDescription>
              Select a role to inspect or update its permission matrix
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {roles.map((role) => {
              const active = role.id === selectedRole?.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition-all",
                    active
                      ? "border-teal-300 bg-teal-50/70 shadow-sm"
                      : "border-transparent hover:border-border hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                      {role.name}
                      {role.isSystem && (
                        <Lock className="h-3 w-3 text-slate-400" />
                      )}
                    </span>
                    <Badge
                      variant={role.scope === "ORGANIZATION" ? "info" : "secondary"}
                      className="text-[10px]"
                    >
                      {role.scope}
                    </Badge>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{role.permissionCodes.length} permissions</span>
                    <span>{role.assignedUsersCount} assignments</span>
                  </div>
                </button>
              );
            })}
          </CardContent>
        </Card>

        {/* Permission Matrix */}
        <Card className="lg:col-span-8">
          {selectedRole && (
            <>
              <CardHeader className="border-b space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-teal-700" />
                      <CardTitle className="text-lg">{selectedRole.name}</CardTitle>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {selectedRole.code}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">
                      {selectedRole.description || "Custom DaVinci Dental operational role."}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canDelete && !selectedRole.isSystem && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDeleteRole}
                        className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    )}
                    {canEdit && hasUnsavedChanges && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setDraftPermissions(new Set(selectedRole.permissionCodes))
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        size="sm"
                        disabled={!hasUnsavedChanges || saving}
                        onClick={handleSavePermissions}
                      >
                        {saving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Save Matrix
                      </Button>
                    )}
                  </div>
                </div>
                {selectedRole.code === "SUPER_ADMIN" && (
                  <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                    Core governance permissions for Super Admin are locked server-side to prevent administrative lockout.
                  </p>
                )}
              </CardHeader>

              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="py-3 px-4 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Module
                      </th>
                      {ACTION_COLUMNS.map((act) => (
                        <th
                          key={act}
                          className="py-3 px-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          {act}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {modules.map((mod) => (
                      <tr key={mod.key} className="border-b last:border-0 hover:bg-muted/25">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900">
                              {mod.label}
                            </span>
                            {mod.phase > 1 && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                P{mod.phase}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {mod.description}
                          </div>
                        </td>
                        {ACTION_COLUMNS.map((action) => {
                          const perm = permissionLookup.get(`${mod.key}:${action}`);
                          if (!perm) {
                            return (
                              <td
                                key={action}
                                className="py-3 px-2 text-center text-slate-300"
                              >
                                —
                              </td>
                            );
                          }
                          const checked = draftPermissions.has(perm.code);
                          return (
                            <td key={action} className="py-3 px-2 text-center">
                              <div className="flex justify-center">
                                <Checkbox
                                  checked={checked}
                                  disabled={!canEdit}
                                  onCheckedChange={() => togglePerm(perm.code)}
                                  aria-label={`${mod.label} ${action}`}
                                />
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </>
          )}
        </Card>
      </div>

      {/* Create Custom Role Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Custom Role</DialogTitle>
            <DialogDescription>
              Define a new clinic role and configure its granular permissions in the matrix.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRole} className="space-y-4">
            {createError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {createError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="role-name">Role Name *</Label>
              <Input
                id="role-name"
                required
                placeholder="Senior Front Desk Coordinator"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="role-code">Role Code *</Label>
                <Input
                  id="role-code"
                  required
                  placeholder="SENIOR_RECEPTIONIST"
                  value={newCode}
                  onChange={(e) =>
                    setNewCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="role-scope">Access Scope</Label>
                <Select
                  value={newScope}
                  onValueChange={(v) =>
                    setNewScope(v as "BRANCH" | "ORGANIZATION")
                  }
                >
                  <SelectTrigger id="role-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BRANCH">Branch-Scoped</SelectItem>
                    <SelectItem value="ORGANIZATION">Organization-Wide</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-desc">Description</Label>
              <Textarea
                id="role-desc"
                placeholder="Describe responsibilities and clinical boundaries for this role..."
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Role
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

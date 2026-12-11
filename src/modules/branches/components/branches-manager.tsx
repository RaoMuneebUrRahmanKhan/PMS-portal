"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Building2,
  Plus,
  Search,
  MapPin,
  Phone,
  Mail,
  Users,
  Pencil,
  Power,
  ArrowUpRight,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";

export interface BranchItem {
  id: string;
  code: string;
  name: string;
  type: "MAIN" | "CLINIC" | "SATELLITE";
  phone: string | null;
  email: string | null;
  address: string;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
  timezone: string;
  isHeadquarters: boolean;
  isActive: boolean;
  staffCount: number;
  auditEventCount: number;
}

interface BranchesManagerProps {
  initialBranches: BranchItem[];
  canCreate: boolean;
  canEdit: boolean;
}

const EMPTY_FORM = {
  code: "",
  name: "",
  type: "CLINIC" as "MAIN" | "CLINIC" | "SATELLITE",
  phone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
  country: "Pakistan",
  timezone: "Asia/Karachi",
  isHeadquarters: false,
  isActive: true,
};

export function BranchesManager({
  initialBranches,
  canCreate,
  canEdit,
}: BranchesManagerProps) {
  const router = useRouter();
  const [branches, setBranches] = React.useState<BranchItem[]>(initialBranches);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [typeFilter, setTypeFilter] = React.useState<"ALL" | "MAIN" | "CLINIC" | "SATELLITE">("ALL");
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingBranch, setEditingBranch] = React.useState<BranchItem | null>(null);
  const [formState, setFormState] = React.useState(EMPTY_FORM);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setBranches(initialBranches);
  }, [initialBranches]);

  async function refreshBranches() {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/branches", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Failed to load branches");
      setBranches(data.branches);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load branches");
    } finally {
      setIsLoading(false);
    }
  }

  function openCreate() {
    setEditingBranch(null);
    setFormState(EMPTY_FORM);
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(branch: BranchItem) {
    setEditingBranch(branch);
    setFormState({
      code: branch.code,
      name: branch.name,
      type: branch.type,
      phone: branch.phone ?? "",
      email: branch.email ?? "",
      address: branch.address,
      city: branch.city,
      state: branch.state ?? "",
      postalCode: branch.postalCode ?? "",
      country: branch.country,
      timezone: branch.timezone,
      isHeadquarters: branch.isHeadquarters,
      isActive: branch.isActive,
    });
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);

    try {
      const url = editingBranch
        ? `/api/branches/${editingBranch.id}`
        : "/api/branches";
      const method = editingBranch ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formState,
          code: formState.code.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Could not save branch");
      }

      toast.success(
        editingBranch
          ? `Updated branch ${data.branch.name}`
          : `Created branch ${data.branch.name}`
      );
      setDialogOpen(false);
      await refreshBranches();
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save branch");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(branch: BranchItem) {
    try {
      const res = await fetch(`/api/branches/${branch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !branch.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Status update failed");
      }
      toast.success(
        `${branch.name} is now ${!branch.isActive ? "Active" : "Inactive"}`
      );
      await refreshBranches();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update status");
    }
  }

  const filteredBranches = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (statusFilter === "ACTIVE" && !b.isActive) return false;
      if (statusFilter === "INACTIVE" && b.isActive) return false;
      if (typeFilter !== "ALL" && b.type !== typeFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q)
      );
    });
  }, [branches, search, statusFilter, typeFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branch Management"
        description="Configure DaVinci Dental clinic locations, headquarters assignment, operating status, and branch-level staff rosters."
        badge={
          <Badge variant="info">
            {branches.filter((b) => b.isActive).length} Active / {branches.length} Total
          </Badge>
        }
        actions={
          canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Branch
            </Button>
          )
        }
      />

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by branch name, code, city, or address..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                value={statusFilter}
                onValueChange={(v) =>
                  setStatusFilter(v as "ALL" | "ACTIVE" | "INACTIVE")
                }
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={typeFilter}
                onValueChange={(v) =>
                  setTypeFilter(v as "ALL" | "MAIN" | "CLINIC" | "SATELLITE")
                }
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Branch Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Types</SelectItem>
                  <SelectItem value="MAIN">Main Clinic</SelectItem>
                  <SelectItem value="CLINIC">Clinic</SelectItem>
                  <SelectItem value="SATELLITE">Satellite</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {loadError ? (
        <ErrorState message={loadError} onRetry={refreshBranches} />
      ) : filteredBranches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No matching branches found"
          description={
            search || statusFilter !== "ALL" || typeFilter !== "ALL"
              ? "Try clearing your search or filters to see your authorized clinic branches."
              : "Add your first DaVinci Dental clinic branch to begin assigning staff and clinical operations."
          }
          action={
            search || statusFilter !== "ALL" || typeFilter !== "ALL" ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setTypeFilter("ALL");
                }}
              >
                Clear filters
              </Button>
            ) : canCreate ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Branch
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredBranches.map((branch) => (
            <Card
              key={branch.id}
              className="flex flex-col justify-between transition-shadow hover:shadow-md"
            >
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                        {branch.code}
                      </span>
                      {branch.isHeadquarters && (
                        <Badge variant="info" className="text-[10px]">
                          HQ
                        </Badge>
                      )}
                      <Badge variant="outline" className="text-[10px]">
                        {branch.type}
                      </Badge>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 truncate pt-1">
                      {branch.name}
                    </h3>
                  </div>
                  <Badge variant={branch.isActive ? "success" : "secondary"}>
                    {branch.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>

                <div className="space-y-2 text-xs text-slate-600">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                    <span>
                      {branch.address}, {branch.city}
                      {branch.state ? `, ${branch.state}` : ""}
                    </span>
                  </div>
                  {branch.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{branch.phone}</span>
                    </div>
                  )}
                  {branch.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{branch.email}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t pt-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Users className="h-3.5 w-3.5 text-teal-600" />
                    {branch.staffCount} assigned staff
                  </span>
                  <span className="text-muted-foreground">{branch.timezone}</span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link href={`/branches/${branch.id}`}>
                      View Branch
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  {canEdit && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(branch)}
                        title="Edit branch"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleToggleActive(branch)}
                        disabled={isLoading || (branch.isHeadquarters && branch.isActive)}
                        title={
                          branch.isHeadquarters && branch.isActive
                            ? "Headquarters branch cannot be deactivated directly"
                            : branch.isActive
                              ? "Deactivate branch"
                              : "Activate branch"
                        }
                      >
                        <Power
                          className={
                            branch.isActive
                              ? "h-4 w-4 text-emerald-600"
                              : "h-4 w-4 text-slate-400"
                          }
                        />
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingBranch ? `Edit Branch — ${editingBranch.name}` : "Create New Clinic Branch"}
            </DialogTitle>
            <DialogDescription>
              Every operational record in DaVinci PMS is linked to an authorized branch.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="branch-code">Branch Code *</Label>
                <Input
                  id="branch-code"
                  required
                  placeholder="DV-KHI-01"
                  value={formState.code}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, code: e.target.value.toUpperCase() }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-type">Branch Type *</Label>
                <Select
                  value={formState.type}
                  onValueChange={(v) =>
                    setFormState((s) => ({
                      ...s,
                      type: v as "MAIN" | "CLINIC" | "SATELLITE",
                    }))
                  }
                >
                  <SelectTrigger id="branch-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MAIN">Main Clinic</SelectItem>
                    <SelectItem value="CLINIC">Clinic</SelectItem>
                    <SelectItem value="SATELLITE">Satellite</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-name">Branch Name *</Label>
              <Input
                id="branch-name"
                required
                placeholder="Clifton Specialist Dental Center"
                value={formState.name}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, name: e.target.value }))
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="branch-phone">Phone</Label>
                <Input
                  id="branch-phone"
                  placeholder="+92-21-35831100"
                  value={formState.phone}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, phone: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-email">Branch Email</Label>
                <Input
                  id="branch-email"
                  type="email"
                  placeholder="clifton@davincidental.pk"
                  value={formState.email}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, email: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-address">Street Address *</Label>
              <Input
                id="branch-address"
                required
                placeholder="Plot 12-C, Block 4 Clifton"
                value={formState.address}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, address: e.target.value }))
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="branch-city">City *</Label>
                <Input
                  id="branch-city"
                  required
                  placeholder="Karachi"
                  value={formState.city}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, city: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-state">Province / State</Label>
                <Input
                  id="branch-state"
                  placeholder="Sindh"
                  value={formState.state}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, state: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-postal">Postal Code</Label>
                <Input
                  id="branch-postal"
                  placeholder="75600"
                  value={formState.postalCode}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, postalCode: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border bg-slate-50 p-3.5">
              <div className="flex items-center gap-3">
                <Switch
                  id="branch-hq"
                  checked={formState.isHeadquarters}
                  onCheckedChange={(v) =>
                    setFormState((s) => ({ ...s, isHeadquarters: v }))
                  }
                />
                <Label htmlFor="branch-hq" className="cursor-pointer">
                  <span className="block text-sm font-medium">Headquarters</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    Designate as primary central clinic
                  </span>
                </Label>
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  id="branch-active"
                  checked={formState.isActive}
                  onCheckedChange={(v) =>
                    setFormState((s) => ({ ...s, isActive: v }))
                  }
                />
                <Label htmlFor="branch-active" className="cursor-pointer">
                  <span className="block text-sm font-medium">Active</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    Open for clinic operations
                  </span>
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingBranch ? "Save Changes" : "Create Branch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Stethoscope,
  Plus,
  Search,
  Building2,
  CalendarClock,
  Phone,
  Mail,
  Pencil,
  ArrowUpRight,
  Loader2,
  Banknote,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { formatCurrency } from "@/lib/utils";

export interface DoctorListItem {
  id: string;
  doctorCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  qualifications: string;
  specialization: string;
  licenseNumber: string | null;
  experienceYears: number | null;
  defaultConsultationFee: number;
  bio: string | null;
  status: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
  branches: {
    id: string;
    code: string;
    name: string;
    city: string;
    consultationFee: number;
    slotDurationMinutes: number;
    isPrimary: boolean;
  }[];
  workingDaysCount: number;
  upcomingAppointmentsCount: number;
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
  city: string;
}

interface DoctorBranchDraft {
  branchId: string;
  consultationFee: number;
  slotDurationMinutes: number;
  isPrimary: boolean;
}

interface DoctorsManagerProps {
  initialDoctors: DoctorListItem[];
  branchOptions: BranchOption[];
  currency: string;
  canCreate: boolean;
  canEdit: boolean;
}

export function DoctorsManager({
  initialDoctors,
  branchOptions,
  currency,
  canCreate,
  canEdit,
}: DoctorsManagerProps) {
  const router = useRouter();
  const [doctors, setDoctors] = React.useState(initialDoctors);
  const [search, setSearch] = React.useState("");
  const [branchFilter, setBranchFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [specFilter, setSpecFilter] = React.useState("ALL");
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<DoctorListItem | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    qualifications: "",
    specialization: "",
    licenseNumber: "",
    experienceYears: "",
    defaultConsultationFee: "3000",
    bio: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE" | "ON_LEAVE",
  });
  const [branchAssignments, setBranchAssignments] = React.useState<
    DoctorBranchDraft[]
  >([]);

  React.useEffect(() => {
    setDoctors(initialDoctors);
  }, [initialDoctors]);

  const specializations = React.useMemo(
    () => Array.from(new Set(doctors.map((d) => d.specialization))).sort(),
    [doctors]
  );

  async function refreshDoctors() {
    setLoadError(null);
    try {
      const res = await fetch("/api/doctors", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load doctors");
      setDoctors(json.doctors);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load doctors");
    }
  }

  function openCreate() {
    setEditing(null);
    setForm({
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      qualifications: "",
      specialization: "",
      licenseNumber: "",
      experienceYears: "",
      defaultConsultationFee: "3000",
      bio: "",
      status: "ACTIVE",
    });
    setBranchAssignments(
      branchOptions[0]
        ? [
            {
              branchId: branchOptions[0].id,
              consultationFee: 3000,
              slotDurationMinutes: 30,
              isPrimary: true,
            },
          ]
        : []
    );
    setFormError(null);
    setDialogOpen(true);
  }

  function openEdit(doc: DoctorListItem) {
    setEditing(doc);
    setForm({
      firstName: doc.firstName,
      lastName: doc.lastName,
      email: doc.email,
      phone: doc.phone,
      qualifications: doc.qualifications,
      specialization: doc.specialization,
      licenseNumber: doc.licenseNumber ?? "",
      experienceYears:
        doc.experienceYears !== null ? String(doc.experienceYears) : "",
      defaultConsultationFee: String(doc.defaultConsultationFee),
      bio: doc.bio ?? "",
      status: doc.status,
    });
    setBranchAssignments(
      doc.branches
        .filter((b) => branchOptions.some((opt) => opt.id === b.id))
        .map((b) => ({
          branchId: b.id,
          consultationFee: b.consultationFee,
          slotDurationMinutes: b.slotDurationMinutes,
          isPrimary: b.isPrimary,
        }))
    );
    setFormError(null);
    setDialogOpen(true);
  }

  function toggleBranch(branchId: string) {
    setBranchAssignments((prev) => {
      const exists = prev.find((b) => b.branchId === branchId);
      if (exists) {
        const next = prev.filter((b) => b.branchId !== branchId);
        if (next.length > 0 && !next.some((b) => b.isPrimary)) {
          next[0] = { ...next[0], isPrimary: true };
        }
        return next;
      }
      return [
        ...prev,
        {
          branchId,
          consultationFee: Number(form.defaultConsultationFee) || 3000,
          slotDurationMinutes: 30,
          isPrimary: prev.length === 0,
        },
      ];
    });
  }

  function updateBranchAssignment(
    branchId: string,
    patch: Partial<DoctorBranchDraft>
  ) {
    setBranchAssignments((prev) =>
      prev.map((b) => {
        if (patch.isPrimary) {
          return b.branchId === branchId
            ? { ...b, ...patch, isPrimary: true }
            : { ...b, isPrimary: false };
        }
        return b.branchId === branchId ? { ...b, ...patch } : b;
      })
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (branchAssignments.length === 0) {
      setFormError("Assign the doctor to at least one branch.");
      return;
    }
    setSubmitting(true);
    setFormError(null);

    try {
      const url = editing ? `/api/doctors/${editing.id}` : "/api/doctors";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          phone: form.phone,
          qualifications: form.qualifications,
          specialization: form.specialization,
          licenseNumber: form.licenseNumber,
          experienceYears: form.experienceYears
            ? Number(form.experienceYears)
            : undefined,
          defaultConsultationFee: Number(form.defaultConsultationFee) || 0,
          bio: form.bio,
          status: form.status,
          branches: branchAssignments.map((b) => ({
            ...b,
            isActive: true,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Could not save doctor profile");
      }

      toast.success(
        editing
          ? `Updated Dr. ${form.firstName} ${form.lastName}`
          : `Registered Dr. ${form.firstName} ${form.lastName} (${json.doctor.doctorCode})`
      );
      setDialogOpen(false);
      await refreshDoctors();
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredDoctors = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((d) => {
      if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
      if (specFilter !== "ALL" && d.specialization !== specFilter) return false;
      if (
        branchFilter !== "ALL" &&
        !d.branches.some((b) => b.id === branchFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.doctorCode.toLowerCase().includes(q) ||
        d.specialization.toLowerCase().includes(q) ||
        d.qualifications.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q)
      );
    });
  }, [doctors, search, statusFilter, specFilter, branchFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dental Doctors"
        description="Manage dental specialist profiles, multi-branch assignments, branch-specific consultation fees, weekly schedules, and leave calendars."
        badge={
          <Badge variant="info">
            {doctors.filter((d) => d.status === "ACTIVE").length} Active Doctors
          </Badge>
        }
        actions={
          canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Register Doctor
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
                placeholder="Search doctors by name, code, specialization, or qualifications..."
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
              <Select value={specFilter} onValueChange={setSpecFilter}>
                <SelectTrigger className="w-[190px]">
                  <SelectValue placeholder="Specialization" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Specializations</SelectItem>
                  {specializations.map((sp) => (
                    <SelectItem key={sp} value={sp}>
                      {sp}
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
                  <SelectItem value="ON_LEAVE">On Leave</SelectItem>
                  <SelectItem value="INACTIVE">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cards */}
      {loadError ? (
        <ErrorState message={loadError} onRetry={refreshDoctors} />
      ) : filteredDoctors.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="No matching dental doctors"
          description="Try adjusting your filters or register a new dental practitioner for your branch."
          action={
            canCreate ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Register Doctor
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredDoctors.map((doc) => (
            <Card
              key={doc.id}
              className="flex flex-col justify-between transition-shadow hover:shadow-md"
            >
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                        {doc.doctorCode}
                      </span>
                      {doc.experienceYears ? (
                        <span className="text-[11px] text-muted-foreground">
                          {doc.experienceYears} yrs exp
                        </span>
                      ) : null}
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 truncate pt-0.5">
                      {doc.fullName}
                    </h3>
                    <p className="text-xs font-medium text-teal-700">
                      {doc.specialization}
                    </p>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {doc.qualifications}
                    </p>
                  </div>
                  <Badge
                    variant={
                      doc.status === "ACTIVE"
                        ? "success"
                        : doc.status === "ON_LEAVE"
                          ? "warning"
                          : "secondary"
                    }
                  >
                    {doc.status.replace("_", " ")}
                  </Badge>
                </div>

                {/* Branch-specific fees */}
                <div className="space-y-1.5 rounded-lg border bg-slate-50/70 p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Building2 className="h-3 w-3" />
                    Assigned Branches & Fees
                  </div>
                  {doc.branches.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-700 truncate">
                        <span className="font-mono font-semibold text-slate-900">
                          {b.code}
                        </span>{" "}
                        · {b.name}
                      </span>
                      <span className="font-mono font-semibold text-teal-800 shrink-0 ml-2">
                        {formatCurrency(b.consultationFee, currency)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{doc.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">{doc.email}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5 text-teal-600" />
                    {doc.upcomingAppointmentsCount} upcoming appts
                  </span>
                  <span>{doc.workingDaysCount} scheduled days</span>
                </div>

                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link href={`/doctors/${doc.id}`}>
                      Schedules & Profile
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(doc)}
                      title="Edit doctor profile"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Register / Edit Doctor Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit ${editing.fullName}` : "Register Dental Doctor"}
            </DialogTitle>
            <DialogDescription>
              Configure clinical credentials and branch-specific consultation fees & slot durations.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>First Name *</Label>
                <Input
                  required
                  value={form.firstName}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, firstName: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Last Name *</Label>
                <Input
                  required
                  value={form.lastName}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, lastName: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Email *</Label>
                <Input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, email: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone *</Label>
                <Input
                  required
                  value={form.phone}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, phone: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Qualifications *</Label>
                <Input
                  required
                  placeholder="BDS, FCPS (Orthodontics)"
                  value={form.qualifications}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, qualifications: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Specialization *</Label>
                <Input
                  required
                  placeholder="Endodontics / Oral Surgery / Orthodontics"
                  value={form.specialization}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, specialization: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>PMDC / License #</Label>
                <Input
                  value={form.licenseNumber}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, licenseNumber: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Experience (yrs)</Label>
                <Input
                  type="number"
                  min={0}
                  max={70}
                  value={form.experienceYears}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, experienceYears: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default Fee ({currency})</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={form.defaultConsultationFee}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      defaultConsultationFee: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm((s) => ({
                      ...s,
                      status: v as "ACTIVE" | "INACTIVE" | "ON_LEAVE",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="ON_LEAVE">On Leave</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Multi-branch assignments with branch-specific fees */}
            <div className="rounded-xl border bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5">
                  <Banknote className="h-4 w-4 text-teal-700" />
                  Branch Assignments & Branch-Specific Consultation Fees *
                </Label>
              </div>
              <div className="space-y-2">
                {branchOptions.map((b) => {
                  const assigned = branchAssignments.find(
                    (a) => a.branchId === b.id
                  );
                  return (
                    <div
                      key={b.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border bg-white p-3"
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <Checkbox
                          checked={Boolean(assigned)}
                          onCheckedChange={() => toggleBranch(b.id)}
                        />
                        <span className="text-xs">
                          <span className="font-semibold text-slate-900">
                            {b.name}
                          </span>{" "}
                          <span className="font-mono text-muted-foreground">
                            ({b.code})
                          </span>
                        </span>
                      </label>

                      {assigned && (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">
                              Fee ({currency}):
                            </span>
                            <Input
                              type="number"
                              min={0}
                              className="h-8 w-24 text-xs"
                              value={assigned.consultationFee}
                              onChange={(e) =>
                                updateBranchAssignment(b.id, {
                                  consultationFee: Number(e.target.value) || 0,
                                })
                              }
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">
                              Slot:
                            </span>
                            <Select
                              value={String(assigned.slotDurationMinutes)}
                              onValueChange={(v) =>
                                updateBranchAssignment(b.id, {
                                  slotDurationMinutes: Number(v),
                                })
                              }
                            >
                              <SelectTrigger className="h-8 w-20 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="15">15m</SelectItem>
                                <SelectItem value="20">20m</SelectItem>
                                <SelectItem value="30">30m</SelectItem>
                                <SelectItem value="45">45m</SelectItem>
                                <SelectItem value="60">60m</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={assigned.isPrimary ? "default" : "outline"}
                            className="h-7 text-[11px]"
                            onClick={() =>
                              updateBranchAssignment(b.id, { isPrimary: true })
                            }
                          >
                            {assigned.isPrimary ? "Primary" : "Set Primary"}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Clinical Bio</Label>
              <Textarea
                rows={2}
                value={form.bio}
                onChange={(e) => setForm((s) => ({ ...s, bio: e.target.value }))}
              />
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
                {editing ? "Save Doctor Profile" : "Register Doctor"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

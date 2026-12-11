"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from "@tanstack/react-table";
import { toast } from "sonner";
import {
  UserRound,
  Plus,
  Search,
  AlertTriangle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Building2,
  CalendarDays,
  FileText,
  Loader2,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { formatDateTime } from "@/lib/utils";

export interface PatientListRow {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  dateOfBirth: string | Date;
  gender: "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";
  phone: string;
  email: string | null;
  city: string | null;
  status: "ACTIVE" | "INACTIVE";
  registeredAt: string | Date;
  registeredBranch: { id: string; code: string; name: string; city: string };
  visitedBranches: { id: string; code: string; name: string; isHomeBranch: boolean }[];
  appointmentsCount: number;
  documentsCount: number;
}

interface DuplicateMatchUI {
  patient: {
    id: string;
    patientCode: string;
    firstName: string;
    lastName: string;
    phone: string;
    registeredBranch: { code: string; name: string };
  };
  score: number;
  severity: "EXACT" | "POSSIBLE";
  matchedRules: string[];
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
}

interface PatientsManagerProps {
  initialData: {
    items: PatientListRow[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  branchOptions: BranchOption[];
  defaultBranchId: string;
  canCreate: boolean;
}

function calcAge(dob: string | Date): number {
  const d = new Date(dob);
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

export function PatientsManager({
  initialData,
  branchOptions,
  defaultBranchId,
  canCreate,
}: PatientsManagerProps) {
  const router = useRouter();
  const [data, setData] = React.useState(initialData);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [genderFilter, setGenderFilter] = React.useState("ALL");
  const [branchFilter, setBranchFilter] = React.useState("ALL");
  const [registeredFrom, setRegisteredFrom] = React.useState("");
  const [registeredTo, setRegisteredTo] = React.useState("");
  const [page, setPage] = React.useState(initialData.page);
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Registration modal state
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [duplicates, setDuplicates] = React.useState<DuplicateMatchUI[]>([]);
  const [hasExactDuplicate, setHasExactDuplicate] = React.useState(false);
  const [checkingDupes, setCheckingDupes] = React.useState(false);
  const [allowPossibleDuplicate, setAllowPossibleDuplicate] = React.useState(false);

  const [form, setForm] = React.useState({
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    gender: "FEMALE" as "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY",
    phone: "",
    email: "",
    address: "",
    city: "",
    bloodGroup: "",
    registeredBranchId: defaultBranchId,
    emergencyName: "",
    emergencyRelationship: "",
    emergencyPhone: "",
    allergies: "",
    chronicConditions: "",
    currentMedications: "",
    chiefComplaints: "",
    previousTreatments: "",
  });

  async function fetchPatients(nextPage = 1) {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: "15",
        scope: "ORGANIZATION",
      });
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (genderFilter !== "ALL") params.set("gender", genderFilter);
      if (branchFilter !== "ALL") params.set("branchId", branchFilter);
      if (registeredFrom) params.set("registeredFrom", registeredFrom);
      if (registeredTo) params.set("registeredTo", registeredTo);

      const res = await fetch(`/api/patients?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to load patients");
      setData(json);
      setPage(nextPage);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load patients");
    } finally {
      setLoading(false);
    }
  }

  // Live duplicate detection as staff fills phone/name/DOB/email
  React.useEffect(() => {
    if (!dialogOpen) return;
    const hasProbe =
      form.phone.replace(/\D/g, "").length >= 7 ||
      (form.firstName.trim().length >= 2 && form.lastName.trim().length >= 2) ||
      form.email.includes("@");

    if (!hasProbe) {
      setDuplicates([]);
      setHasExactDuplicate(false);
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingDupes(true);
      try {
        const res = await fetch("/api/patients/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            firstName: form.firstName,
            lastName: form.lastName,
            dateOfBirth: form.dateOfBirth || undefined,
            phone: form.phone,
            email: form.email,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          setDuplicates(json.matches ?? []);
          setHasExactDuplicate(Boolean(json.hasExactDuplicate));
        }
      } finally {
        setCheckingDupes(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [dialogOpen, form.firstName, form.lastName, form.dateOfBirth, form.phone, form.email]);

  function openCreateDialog() {
    setForm({
      firstName: "",
      lastName: "",
      dateOfBirth: "",
      gender: "FEMALE",
      phone: "",
      email: "",
      address: "",
      city: "",
      bloodGroup: "",
      registeredBranchId: defaultBranchId || branchOptions[0]?.id || "",
      emergencyName: "",
      emergencyRelationship: "",
      emergencyPhone: "",
      allergies: "",
      chronicConditions: "",
      currentMedications: "",
      chiefComplaints: "",
      previousTreatments: "",
    });
    setDuplicates([]);
    setHasExactDuplicate(false);
    setAllowPossibleDuplicate(false);
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (hasExactDuplicate) {
      setFormError(
        "Exact duplicate patient detected. Open the existing centralized patient profile instead."
      );
      return;
    }
    if (duplicates.length > 0 && !allowPossibleDuplicate) {
      setFormError(
        "Please verify the possible duplicate matches above or check the confirmation box if this is a different person."
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const splitList = (raw: string) =>
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

      const payload = {
        firstName: form.firstName,
        lastName: form.lastName,
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
        phone: form.phone,
        email: form.email,
        address: form.address,
        city: form.city,
        bloodGroup: form.bloodGroup,
        registeredBranchId: form.registeredBranchId,
        allowPossibleDuplicate,
        ...(form.emergencyName.trim() && form.emergencyPhone.trim()
          ? {
              emergencyContact: {
                name: form.emergencyName,
                relationship: form.emergencyRelationship || "Family",
                phone: form.emergencyPhone,
                isEmergency: true,
                isPrimary: true,
              },
            }
          : {}),
        medicalHistory: {
          allergies: splitList(form.allergies),
          chronicConditions: splitList(form.chronicConditions),
          currentMedications: splitList(form.currentMedications),
        },
        dentalHistory: {
          chiefComplaints: form.chiefComplaints,
          previousTreatments: form.previousTreatments,
        },
      };

      const res = await fetch("/api/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to register patient");
      }

      toast.success(
        `Registered ${json.patient.firstName} ${json.patient.lastName} (${json.patient.patientCode})`
      );
      setDialogOpen(false);
      await fetchPatients(1);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  const columns = React.useMemo<ColumnDef<PatientListRow>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: "Patient",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div>
              <Link
                href={`/patients/${p.id}`}
                className="font-semibold text-slate-900 hover:text-teal-700 transition-colors"
              >
                {p.fullName}
              </Link>
              <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                <span className="font-mono font-medium text-teal-700">
                  {p.patientCode}
                </span>
                <span>·</span>
                <span>
                  {calcAge(p.dateOfBirth)} yrs · {p.gender.replace(/_/g, " ")}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "phone",
        header: "Contact",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-slate-800">{row.original.phone}</div>
            <div className="text-muted-foreground truncate max-w-[180px]">
              {row.original.email ?? row.original.city ?? "—"}
            </div>
          </div>
        ),
      },
      {
        id: "branches",
        header: "Home & Visited Branches",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex flex-wrap gap-1">
              <Badge variant="info" className="text-[10px] font-mono">
                {p.registeredBranch.code} (Home)
              </Badge>
              {p.visitedBranches
                .filter((b) => b.id !== p.registeredBranch.id)
                .map((b) => (
                  <Badge key={b.id} variant="secondary" className="text-[10px] font-mono">
                    {b.code}
                  </Badge>
                ))}
            </div>
          );
        },
      },
      {
        id: "activity",
        header: "Records",
        cell: ({ row }) => (
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1" title="Appointments">
              <CalendarDays className="h-3.5 w-3.5 text-teal-600" />
              {row.original.appointmentsCount}
            </span>
            <span className="inline-flex items-center gap-1" title="Documents">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              {row.original.documentsCount}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status === "ACTIVE" ? "success" : "secondary"}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "registeredAt",
        header: "Registered",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatDateTime(row.original.registeredAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="text-right">
            <Button asChild variant="ghost" size="sm">
              <Link href={`/patients/${row.original.id}`}>
                Profile
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  const table = useReactTable({
    data: data.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patient Registry"
        description="Centralized organization-wide patient records accessible across authorized DaVinci branches without duplicating identities."
        badge={
          <Badge variant="info" className="gap-1.5">
            <Globe className="h-3 w-3" />
            {data.total} Centralized Patients
          </Badge>
        }
        actions={
          canCreate && (
            <Button onClick={openCreateDialog}>
              <Plus className="h-4 w-4" />
              Register Patient
            </Button>
          )
        }
      />

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchPatients(1);
            }}
            className="space-y-3"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by patient name, PAT-ID, phone number, or email..."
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
                    <SelectItem value="ALL">All Branches (Central)</SelectItem>
                    {branchOptions.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[130px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={genderFilter} onValueChange={setGenderFilter}>
                  <SelectTrigger className="w-[135px]">
                    <SelectValue placeholder="Gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Genders</SelectItem>
                    <SelectItem value="MALE">Male</SelectItem>
                    <SelectItem value="FEMALE">Female</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Search
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span>Registered from:</span>
                <Input
                  type="date"
                  value={registeredFrom}
                  onChange={(e) => setRegisteredFrom(e.target.value)}
                  className="h-8 w-[145px] text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span>to:</span>
                <Input
                  type="date"
                  value={registeredTo}
                  onChange={(e) => setRegisteredTo(e.target.value)}
                  className="h-8 w-[145px] text-xs"
                />
              </div>
              {(search ||
                statusFilter !== "ALL" ||
                genderFilter !== "ALL" ||
                branchFilter !== "ALL" ||
                registeredFrom ||
                registeredTo) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("ALL");
                    setGenderFilter("ALL");
                    setBranchFilter("ALL");
                    setRegisteredFrom("");
                    setRegisteredTo("");
                    setTimeout(() => fetchPatients(1), 0);
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Table */}
      {loadError ? (
        <ErrorState message={loadError} onRetry={() => fetchPatients(page)} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={UserRound}
          title="No patients found"
          description="No patient records match your current search or filters. Search across all branches before registering a new patient to prevent duplicate profiles."
          action={
            canCreate ? (
              <Button onClick={openCreateDialog}>
                <Plus className="h-4 w-4" />
                Register Patient
              </Button>
            ) : undefined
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

            <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {data.page} of {data.totalPages} · {data.total} total patients
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => fetchPatients(page - 1)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages || loading}
                  onClick={() => fetchPatients(page + 1)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Register Patient Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Register New Patient</DialogTitle>
            <DialogDescription>
              Generates a unique organization-wide Patient ID (PAT-XXXXXX). Live duplicate detection checks across all DaVinci branches automatically.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRegister} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            {/* Live Duplicate Detection Alert */}
            {duplicates.length > 0 && (
              <Alert variant={hasExactDuplicate ? "destructive" : "warning"}>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>
                  {hasExactDuplicate
                    ? "Exact Duplicate Patient Detected"
                    : "Possible Existing Patient Match Found"}
                </AlertTitle>
                <AlertDescription className="space-y-2 mt-2">
                  <p className="text-xs">
                    A patient must not receive duplicate profiles across branches. Open the existing record below if this is the same individual:
                  </p>
                  <div className="space-y-1.5">
                    {duplicates.map((m) => (
                      <div
                        key={m.patient.id}
                        className="flex items-center justify-between gap-2 rounded-lg border bg-white/90 px-3 py-2 text-xs text-slate-800"
                      >
                        <div>
                          <span className="font-semibold">
                            {m.patient.firstName} {m.patient.lastName}
                          </span>{" "}
                          <span className="font-mono text-teal-700">
                            ({m.patient.patientCode})
                          </span>
                          <div className="text-[11px] text-muted-foreground">
                            {m.patient.phone} · Registered at{" "}
                            {m.patient.registeredBranch.name} · Matched:{" "}
                            {m.matchedRules.join(", ")}
                          </div>
                        </div>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/patients/${m.patient.id}`}>
                            Open Profile
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                  {!hasExactDuplicate && (
                    <label className="flex items-center gap-2 pt-1 text-xs font-medium cursor-pointer">
                      <Checkbox
                        checked={allowPossibleDuplicate}
                        onCheckedChange={(v) => setAllowPossibleDuplicate(Boolean(v))}
                      />
                      <span>
                        I confirmed this is a distinct person (e.g. family member sharing a phone number)
                      </span>
                    </label>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pat-fn">First Name *</Label>
                <Input
                  id="pat-fn"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm((s) => ({ ...s, firstName: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-ln">Last Name *</Label>
                <Input
                  id="pat-ln"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm((s) => ({ ...s, lastName: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pat-dob">Date of Birth *</Label>
                <Input
                  id="pat-dob"
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={form.dateOfBirth}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, dateOfBirth: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-gender">Gender *</Label>
                <Select
                  value={form.gender}
                  onValueChange={(v) =>
                    setForm((s) => ({
                      ...s,
                      gender: v as "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY",
                    }))
                  }
                >
                  <SelectTrigger id="pat-gender">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FEMALE">Female</SelectItem>
                    <SelectItem value="MALE">Male</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                    <SelectItem value="PREFER_NOT_TO_SAY">Prefer not to say</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-bg">Blood Group</Label>
                <Input
                  id="pat-bg"
                  placeholder="e.g. O+"
                  value={form.bloodGroup}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, bloodGroup: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pat-phone" className="flex items-center justify-between">
                  <span>Phone Number *</span>
                  {checkingDupes && (
                    <span className="text-[11px] text-teal-700 font-normal">
                      Checking duplicates...
                    </span>
                  )}
                </Label>
                <Input
                  id="pat-phone"
                  required
                  placeholder="+92-300-1234567"
                  value={form.phone}
                  onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-email">Email</Label>
                <Input
                  id="pat-email"
                  type="email"
                  placeholder="patient@example.com"
                  value={form.email}
                  onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pat-address">Address</Label>
                <Input
                  id="pat-address"
                  value={form.address}
                  onChange={(e) => setForm((s) => ({ ...s, address: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-city">City</Label>
                <Input
                  id="pat-city"
                  placeholder="Lahore"
                  value={form.city}
                  onChange={(e) => setForm((s) => ({ ...s, city: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pat-branch" className="flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-teal-700" />
                Registration Branch *
              </Label>
              <Select
                value={form.registeredBranchId}
                onValueChange={(v) =>
                  setForm((s) => ({ ...s, registeredBranchId: v }))
                }
              >
                <SelectTrigger id="pat-branch">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {branchOptions.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Emergency Contact */}
            <div className="rounded-xl border bg-slate-50/70 p-3.5 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Emergency Contact
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="Contact full name"
                  value={form.emergencyName}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, emergencyName: e.target.value }))
                  }
                />
                <Input
                  placeholder="Relationship (e.g. Spouse)"
                  value={form.emergencyRelationship}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, emergencyRelationship: e.target.value }))
                  }
                />
                <Input
                  placeholder="Emergency phone"
                  value={form.emergencyPhone}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, emergencyPhone: e.target.value }))
                  }
                />
              </div>
            </div>

            {/* Medical & Dental Snapshot */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pat-allergies">Allergies (comma-separated)</Label>
                <Input
                  id="pat-allergies"
                  placeholder="Penicillin, Latex"
                  value={form.allergies}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, allergies: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-conditions">Medical Conditions (comma-separated)</Label>
                <Input
                  id="pat-conditions"
                  placeholder="Hypertension, Diabetes"
                  value={form.chronicConditions}
                  onChange={(e) =>
                    setForm((s) => ({ ...s, chronicConditions: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pat-complaint">Chief Dental Complaint / Notes</Label>
              <Textarea
                id="pat-complaint"
                rows={2}
                placeholder="Reason for initial visit or previous dental treatments..."
                value={form.chiefComplaints}
                onChange={(e) =>
                  setForm((s) => ({ ...s, chiefComplaints: e.target.value }))
                }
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
              <Button type="submit" disabled={submitting || hasExactDuplicate}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Register Patient
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

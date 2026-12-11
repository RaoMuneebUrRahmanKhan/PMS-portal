"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarDays,
  Plus,
  ChevronLeft,
  ChevronRight,
  Clock,
  UserRound,
  Stethoscope,
  Building2,
  Loader2,
  AlertCircle,
  RefreshCw,
  XCircle,
  CheckCircle2,
  Footprints,
  Search,
  List,
  CalendarRange,
  Calendar as CalendarIcon,
} from "lucide-react";
import type { AppointmentStatus, AppointmentTypeCode } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import {
  ALLOWED_STATUS_TRANSITIONS,
  APPOINTMENT_STATUS_META,
  APPOINTMENT_TYPE_LABELS,
  DEFAULT_TYPE_DURATIONS,
  isTerminalAppointmentStatus,
} from "@/modules/appointments/status-machine";
import type { ComputedTimeSlot } from "@/modules/appointments/slots";

export interface AppointmentItem {
  id: string;
  appointmentCode: string;
  branchId: string;
  patientId: string;
  doctorId: string;
  type: AppointmentTypeCode;
  status: AppointmentStatus;
  isWalkIn: boolean;
  scheduledStart: string | Date;
  scheduledEnd: string | Date;
  durationMinutes: number;
  reason: string | null;
  notes: string | null;
  cancellationReason: string | null;
  patientName: string;
  doctorName: string;
  branch: { id: string; code: string; name: string; city: string };
  patient: {
    id: string;
    patientCode: string;
    firstName: string;
    lastName: string;
    phone: string;
  };
  doctor: {
    id: string;
    doctorCode: string;
    firstName: string;
    lastName: string;
    specialization: string;
  };
  statusHistory: {
    id: string;
    fromStatus: AppointmentStatus | null;
    toStatus: AppointmentStatus;
    reason: string | null;
    createdAt: string | Date;
    changedBy: { firstName: string; lastName: string } | null;
  }[];
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
}

interface DoctorOption {
  id: string;
  doctorCode: string;
  fullName: string;
  specialization: string;
  branches: { id: string; code: string; name: string; consultationFee: number }[];
}

interface PatientOption {
  id: string;
  patientCode: string;
  fullName: string;
  phone: string;
}

interface SlotResponse {
  date: string;
  consultationFee: number;
  isWorkingDay: boolean;
  isOnLeave: boolean;
  leaveReason: string | null;
  slots: ComputedTimeSlot[];
}

interface AppointmentsManagerProps {
  initialAppointments: AppointmentItem[];
  branchOptions: BranchOption[];
  doctorOptions: DoctorOption[];
  patientOptions: PatientOption[];
  defaultBranchId: string;
  currency: string;
  initialBookPatientId?: string;
  openBookingOnMount?: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canManageStatus: boolean;
  canCancel: boolean;
}

type CalendarView = "day" | "week" | "month" | "list";

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatTimeShort(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toLocaleTimeString("en-PK", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function startOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = (day === 0 ? -6 : 1) - day; // Monday start
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function getMonthGrid(anchor: Date): Date[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeek(first);
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  return days;
}

export function AppointmentsManager({
  initialAppointments,
  branchOptions,
  doctorOptions,
  patientOptions,
  defaultBranchId,
  currency,
  initialBookPatientId,
  openBookingOnMount,
  canCreate,
  canEdit,
  canManageStatus,
  canCancel,
}: AppointmentsManagerProps) {
  const router = useRouter();
  const [appointments, setAppointments] =
    React.useState<AppointmentItem[]>(initialAppointments);
  const [view, setView] = React.useState<CalendarView>("week");
  const [anchorDate, setAnchorDate] = React.useState<Date>(() => new Date());

  // Filters
  const [branchFilter, setBranchFilter] = React.useState<string>("ALL");
  const [doctorFilter, setDoctorFilter] = React.useState<string>("ALL");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Day view live slot preview (when branch + doctor selected)
  const [daySlotPreview, setDaySlotPreview] = React.useState<SlotResponse | null>(
    null
  );

  // Booking dialog state
  const [bookOpen, setBookOpen] = React.useState(Boolean(openBookingOnMount && canCreate));
  const [bookForm, setBookForm] = React.useState({
    branchId: defaultBranchId || branchOptions[0]?.id || "",
    patientId: initialBookPatientId || patientOptions[0]?.id || "",
    doctorId: "",
    type: "INITIAL_CONSULTATION" as AppointmentTypeCode,
    date: toDateInputValue(new Date()),
    slotStartIso: "",
    walkInTime: "10:00",
    durationMinutes: 30,
    isWalkIn: false,
    reason: "",
    notes: "",
  });
  const [bookSlots, setBookSlots] = React.useState<SlotResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [bookingSubmitting, setBookingSubmitting] = React.useState(false);
  const [bookError, setBookError] = React.useState<string | null>(null);
  const [patientQuery, setPatientQuery] = React.useState("");

  // Detail & action dialogs
  const [selectedApt, setSelectedApt] = React.useState<AppointmentItem | null>(null);
  const [transitioning, setTransitioning] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [cancellationReason, setCancellationReason] = React.useState("");

  // Reschedule dialog
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [rescheduleDate, setRescheduleDate] = React.useState("");
  const [rescheduleSlotIso, setRescheduleSlotIso] = React.useState("");
  const [rescheduleReason, setRescheduleReason] = React.useState("");
  const [rescheduleSlots, setRescheduleSlots] = React.useState<SlotResponse | null>(
    null
  );
  const [loadingRescheduleSlots, setLoadingRescheduleSlots] = React.useState(false);
  const [rescheduling, setRescheduling] = React.useState(false);

  const doctorsForBookBranch = React.useMemo(
    () =>
      doctorOptions.filter((d) =>
        d.branches.some((b) => b.id === bookForm.branchId)
      ),
    [doctorOptions, bookForm.branchId]
  );

  // Keep valid doctor selected when booking branch changes
  React.useEffect(() => {
    if (
      doctorsForBookBranch.length > 0 &&
      !doctorsForBookBranch.some((d) => d.id === bookForm.doctorId)
    ) {
      setBookForm((s) => ({
        ...s,
        doctorId: doctorsForBookBranch[0].id,
        slotStartIso: "",
      }));
    }
  }, [doctorsForBookBranch, bookForm.doctorId]);

  const filteredPatientsForBooking = React.useMemo(() => {
    const q = patientQuery.trim().toLowerCase();
    if (!q) return patientOptions.slice(0, 50);
    return patientOptions
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.patientCode.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [patientOptions, patientQuery]);

  // Compute current date window for fetching
  const dateRange = React.useMemo(() => {
    if (view === "day") {
      const from = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate(),
        0,
        0,
        0
      );
      const to = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate(),
        23,
        59,
        59
      );
      return { from, to };
    }
    if (view === "week") {
      const from = startOfWeek(anchorDate);
      const to = new Date(from);
      to.setDate(from.getDate() + 6);
      to.setHours(23, 59, 59, 999);
      return { from, to };
    }
    const grid = getMonthGrid(anchorDate);
    const from = new Date(grid[0]);
    const to = new Date(grid[grid.length - 1]);
    to.setHours(23, 59, 59, 999);
    return { from, to };
  }, [anchorDate, view]);

  const fetchAppointments = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (view !== "list") {
        params.set("from", dateRange.from.toISOString());
        params.set("to", dateRange.to.toISOString());
      }
      if (branchFilter !== "ALL") params.set("branchId", branchFilter);
      if (doctorFilter !== "ALL") params.set("doctorId", doctorFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/appointments?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to load appointments");
      }
      setAppointments(json.appointments);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load appointments"
      );
    } finally {
      setLoading(false);
    }
  }, [view, dateRange, branchFilter, doctorFilter, statusFilter, search]);

  React.useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Fetch Day View doctor slot availability when Day view + specific doctor are selected
  React.useEffect(() => {
    if (view !== "day" || doctorFilter === "ALL") {
      setDaySlotPreview(null);
      return;
    }
    const doc = doctorOptions.find((d) => d.id === doctorFilter);
    const targetBranch =
      branchFilter !== "ALL"
        ? branchFilter
        : doc?.branches.find((b) =>
            branchOptions.some((opt) => opt.id === b.id)
          )?.id;
    if (!targetBranch) {
      setDaySlotPreview(null);
      return;
    }

    const params = new URLSearchParams({
      doctorId: doctorFilter,
      branchId: targetBranch,
      date: toDateInputValue(anchorDate),
    });

    fetch(`/api/appointments/slots?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setDaySlotPreview(json))
      .catch(() => setDaySlotPreview(null));
  }, [view, doctorFilter, branchFilter, anchorDate, doctorOptions, branchOptions, appointments.length]);

  // Fetch available slots inside Booking Modal
  React.useEffect(() => {
    if (!bookOpen || !bookForm.branchId || !bookForm.doctorId || !bookForm.date) {
      setBookSlots(null);
      return;
    }
    setLoadingSlots(true);
    const params = new URLSearchParams({
      branchId: bookForm.branchId,
      doctorId: bookForm.doctorId,
      date: bookForm.date,
      durationMinutes: String(bookForm.durationMinutes),
    });
    fetch(`/api/appointments/slots?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (!json.error) setBookSlots(json);
        else setBookSlots(null);
      })
      .catch(() => setBookSlots(null))
      .finally(() => setLoadingSlots(false));
  }, [bookOpen, bookForm.branchId, bookForm.doctorId, bookForm.date, bookForm.durationMinutes]);

  // Fetch available slots inside Reschedule Modal
  React.useEffect(() => {
    if (!rescheduleOpen || !selectedApt || !rescheduleDate) {
      setRescheduleSlots(null);
      return;
    }
    setLoadingRescheduleSlots(true);
    const params = new URLSearchParams({
      branchId: selectedApt.branchId,
      doctorId: selectedApt.doctorId,
      date: rescheduleDate,
      durationMinutes: String(selectedApt.durationMinutes),
      excludeAppointmentId: selectedApt.id,
    });
    fetch(`/api/appointments/slots?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (!json.error) setRescheduleSlots(json);
        else setRescheduleSlots(null);
      })
      .catch(() => setRescheduleSlots(null))
      .finally(() => setLoadingRescheduleSlots(false));
  }, [rescheduleOpen, selectedApt, rescheduleDate]);

  function openBookingModal(prefill?: {
    branchId?: string;
    doctorId?: string;
    date?: string;
    slotStartIso?: string;
    isWalkIn?: boolean;
  }) {
    setBookError(null);
    setBookForm((s) => ({
      ...s,
      branchId: prefill?.branchId ?? (branchFilter !== "ALL" ? branchFilter : s.branchId),
      doctorId: prefill?.doctorId ?? (doctorFilter !== "ALL" ? doctorFilter : s.doctorId),
      date: prefill?.date ?? toDateInputValue(anchorDate),
      slotStartIso: prefill?.slotStartIso ?? "",
      isWalkIn: prefill?.isWalkIn ?? false,
      reason: "",
      notes: "",
    }));
    setBookOpen(true);
  }

  async function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    setBookError(null);

    let scheduledStartIso = bookForm.slotStartIso;
    if (bookForm.isWalkIn && !scheduledStartIso) {
      const [h, m] = bookForm.walkInTime.split(":").map(Number);
      const [year, month, day] = bookForm.date.split("-").map(Number);
      scheduledStartIso = new Date(year, month - 1, day, h || 10, m || 0, 0).toISOString();
    }

    if (!scheduledStartIso) {
      setBookError("Please select an available time slot.");
      return;
    }

    setBookingSubmitting(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: bookForm.branchId,
          patientId: bookForm.patientId,
          doctorId: bookForm.doctorId,
          type: bookForm.type,
          scheduledStart: scheduledStartIso,
          durationMinutes: bookForm.durationMinutes,
          isWalkIn: bookForm.isWalkIn,
          reason: bookForm.reason,
          notes: bookForm.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to book appointment");
      }

      toast.success(
        `Booked ${json.appointment.appointmentCode} (${APPOINTMENT_TYPE_LABELS[bookForm.type]})`
      );
      setBookOpen(false);
      await fetchAppointments();
      router.refresh();
    } catch (err) {
      setBookError(err instanceof Error ? err.message : "Booking failed");
    } finally {
      setBookingSubmitting(false);
    }
  }

  async function handleStatusTransition(
    targetStatus: AppointmentStatus,
    reason?: string
  ) {
    if (!selectedApt) return;
    setTransitioning(true);
    try {
      const res = await fetch(`/api/appointments/${selectedApt.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus,
          ...(targetStatus === "CANCELLED"
            ? { cancellationReason: reason }
            : { reason }),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Status update failed");
      }
      toast.success(
        `${selectedApt.appointmentCode} marked as ${APPOINTMENT_STATUS_META[targetStatus].label}`
      );
      setCancelDialogOpen(false);
      setCancellationReason("");
      setSelectedApt(null);
      await fetchAppointments();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status transition failed");
    } finally {
      setTransitioning(false);
    }
  }

  async function handleReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedApt || !rescheduleSlotIso) {
      toast.error("Please select a new available time slot.");
      return;
    }
    setRescheduling(true);
    try {
      const res = await fetch(`/api/appointments/${selectedApt.id}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledStart: rescheduleSlotIso,
          durationMinutes: selectedApt.durationMinutes,
          reason: rescheduleReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Reschedule failed");
      }
      toast.success(`Rescheduled ${selectedApt.appointmentCode}`);
      setRescheduleOpen(false);
      setSelectedApt(null);
      await fetchAppointments();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reschedule");
    } finally {
      setRescheduling(false);
    }
  }

  function shiftDate(delta: number) {
    const next = new Date(anchorDate);
    if (view === "day") next.setDate(next.getDate() + delta);
    else if (view === "week") next.setDate(next.getDate() + delta * 7);
    else next.setMonth(next.getMonth() + delta);
    setAnchorDate(next);
  }

  const periodHeading = React.useMemo(() => {
    if (view === "day") {
      return anchorDate.toLocaleDateString("en-PK", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }
    if (view === "week") {
      const start = startOfWeek(anchorDate);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `${start.toLocaleDateString("en-PK", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-PK", { month: "short", day: "numeric", year: "numeric" })}`;
    }
    return anchorDate.toLocaleDateString("en-PK", {
      month: "long",
      year: "numeric",
    });
  }, [anchorDate, view]);

  const weekDays = React.useMemo(() => {
    const start = startOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const monthDays = React.useMemo(() => getMonthGrid(anchorDate), [anchorDate]);
  const today = new Date();

  const selectedBookDoctorBranchFee = React.useMemo(() => {
    const doc = doctorOptions.find((d) => d.id === bookForm.doctorId);
    return doc?.branches.find((b) => b.id === bookForm.branchId)?.consultationFee;
  }, [doctorOptions, bookForm.doctorId, bookForm.branchId]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointments & Calendar"
        description="Branch-scoped dental appointment scheduling with live doctor slot availability, double-booking protection, walk-in registration, and validated status workflows."
        badge={<Badge variant="info">{appointments.length} in view</Badge>}
        actions={
          canCreate && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => openBookingModal({ isWalkIn: true })}
              >
                <Footprints className="h-4 w-4" />
                Walk-in
              </Button>
              <Button onClick={() => openBookingModal({ isWalkIn: false })}>
                <Plus className="h-4 w-4" />
                Book Appointment
              </Button>
            </div>
          )
        }
      />

      {/* Controls & Filters Bar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* View Switcher & Date Navigation */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border bg-muted p-0.5">
                {(
                  [
                    { id: "day", label: "Day", icon: Clock },
                    { id: "week", label: "Week", icon: CalendarRange },
                    { id: "month", label: "Month", icon: CalendarIcon },
                    { id: "list", label: "List", icon: List },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setView(item.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                        view === item.id
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-muted-foreground hover:text-slate-900"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {view !== "list" && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => shiftDate(-1)}
                    aria-label="Previous period"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => setAnchorDate(new Date())}
                  >
                    Today
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => shiftDate(1)}
                    aria-label="Next period"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <span className="ml-1 text-sm font-semibold text-slate-900">
                    {periodHeading}
                  </span>
                </div>
              )}
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Patient, code..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <Select value={branchFilter} onValueChange={setBranchFilter}>
                <SelectTrigger className="h-8 w-[160px] text-xs">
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

              <Select value={doctorFilter} onValueChange={setDoctorFilter}>
                <SelectTrigger className="h-8 w-[170px] text-xs">
                  <SelectValue placeholder="Doctor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Doctors</SelectItem>
                  {doctorOptions.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-[145px] text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  {(Object.keys(APPOINTMENT_STATUS_META) as AppointmentStatus[]).map(
                    (st) => (
                      <SelectItem key={st} value={st}>
                        {APPOINTMENT_STATUS_META[st].label}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Color-coded Status Legend */}
          <div className="flex flex-wrap items-center gap-3 border-t pt-2.5 text-[11px] text-muted-foreground">
            <span className="font-semibold text-slate-600">Status Legend:</span>
            {(Object.keys(APPOINTMENT_STATUS_META) as AppointmentStatus[]).map((st) => (
              <span key={st} className="inline-flex items-center gap-1.5">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    APPOINTMENT_STATUS_META[st].dotClass
                  )}
                />
                {APPOINTMENT_STATUS_META[st].label}
              </span>
            ))}
            {loading && (
              <span className="ml-auto inline-flex items-center gap-1 text-teal-700">
                <Loader2 className="h-3 w-3 animate-spin" />
                Syncing...
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Main Calendar / List Body */}
      {loadError ? (
        <ErrorState message={loadError} onRetry={fetchAppointments} />
      ) : view === "day" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="border-b py-3.5 flex flex-row items-center justify-between">
              <CardTitle className="text-sm">
                Daily Schedule — {periodHeading}
              </CardTitle>
              {canCreate && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    openBookingModal({ date: toDateInputValue(anchorDate) })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Day
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {appointments.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No appointments scheduled for this day"
                  description="Select a doctor filter to inspect open slots, or book a new appointment for this date."
                />
              ) : (
                appointments.map((apt) => (
                  <button
                    key={apt.id}
                    type="button"
                    onClick={() => setSelectedApt(apt)}
                    className={cn(
                      "w-full text-left rounded-xl border p-3.5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                      APPOINTMENT_STATUS_META[apt.status].calendarClass
                    )}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold">
                          {formatTimeShort(apt.scheduledStart)} –{" "}
                          {formatTimeShort(apt.scheduledEnd)}
                        </span>
                        <span className="font-semibold text-sm">
                          {apt.patientName}
                        </span>
                        <span className="font-mono text-[11px] opacity-80">
                          ({apt.patient.patientCode})
                        </span>
                        {apt.isWalkIn && (
                          <Badge variant="info" className="text-[10px]">
                            Walk-in
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs opacity-90 flex flex-wrap items-center gap-2">
                        <span>{apt.doctorName}</span>
                        <span>·</span>
                        <span>{APPOINTMENT_TYPE_LABELS[apt.type]}</span>
                        <span>·</span>
                        <span className="font-mono">{apt.branch.code}</span>
                      </div>
                      {apt.reason && (
                        <div className="text-xs opacity-75 truncate">
                          {apt.reason}
                        </div>
                      )}
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "shrink-0 bg-white/80",
                        APPOINTMENT_STATUS_META[apt.status].badgeClass
                      )}
                    >
                      {APPOINTMENT_STATUS_META[apt.status].label}
                    </Badge>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          {/* Doctor Available vs Occupied Time Slots Panel */}
          <Card className="lg:col-span-4 h-fit">
            <CardHeader className="border-b py-3.5">
              <CardTitle className="text-sm">Doctor Time Slot Availability</CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {doctorFilter === "ALL" ? (
                <p className="text-xs text-muted-foreground">
                  Select a specific doctor in the filter bar above to view their live available, break, and occupied time slots for {toDateInputValue(anchorDate)}.
                </p>
              ) : !daySlotPreview ? (
                <p className="text-xs text-muted-foreground">
                  No active branch schedule found for the selected doctor on this date.
                </p>
              ) : daySlotPreview.isOnLeave ? (
                <Alert variant="warning">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Doctor is on approved leave on this date.
                    {daySlotPreview.leaveReason ? ` (${daySlotPreview.leaveReason})` : ""}
                  </AlertDescription>
                </Alert>
              ) : !daySlotPreview.isWorkingDay ? (
                <p className="text-xs text-muted-foreground">
                  Doctor is off-duty at this branch on {anchorDate.toLocaleDateString("en-PK", { weekday: "long" })}s.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {daySlotPreview.slots.map((slot) => (
                    <button
                      key={slot.startIso}
                      type="button"
                      disabled={slot.status !== "AVAILABLE" || !canCreate}
                      onClick={() =>
                        openBookingModal({
                          branchId:
                            branchFilter !== "ALL" ? branchFilter : undefined,
                          doctorId: doctorFilter,
                          date: toDateInputValue(anchorDate),
                          slotStartIso: slot.startIso,
                        })
                      }
                      className={cn(
                        "rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                        slot.status === "AVAILABLE"
                          ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                          : slot.status === "BREAK"
                            ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                            : "border-rose-200 bg-rose-50/70 text-rose-800 cursor-not-allowed"
                      )}
                    >
                      <div className="font-mono font-semibold">
                        {slot.startTime}
                      </div>
                      <div className="text-[10px] truncate opacity-85">
                        {slot.status === "AVAILABLE"
                          ? "Available"
                          : slot.status === "BREAK"
                            ? "Break"
                            : slot.occupiedBy?.patientName ?? "Booked"}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : view === "week" ? (
        /* WEEKLY CALENDAR GRID */
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <div className="grid grid-cols-7 min-w-[920px] divide-x">
              {weekDays.map((day) => {
                const dayApts = appointments.filter((a) =>
                  sameDay(new Date(a.scheduledStart), day)
                );
                const isToday = sameDay(day, today);
                return (
                  <div key={day.toISOString()} className="min-h-[420px] flex flex-col">
                    <div
                      className={cn(
                        "flex items-center justify-between border-b px-2.5 py-2.5",
                        isToday ? "bg-teal-50/80" : "bg-muted/30"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(day);
                          setView("day");
                        }}
                        className="text-left hover:underline"
                      >
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {day.toLocaleDateString("en-PK", { weekday: "short" })}
                        </div>
                        <div
                          className={cn(
                            "text-sm font-bold",
                            isToday ? "text-teal-700" : "text-slate-900"
                          )}
                        >
                          {day.getDate()}{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            {day.toLocaleDateString("en-PK", { month: "short" })}
                          </span>
                        </div>
                      </button>
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() =>
                            openBookingModal({ date: toDateInputValue(day) })
                          }
                          className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-teal-700"
                          title="Book on this day"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex-1 p-2 space-y-2 bg-white">
                      {dayApts.length === 0 ? (
                        <div className="pt-8 text-center text-[11px] text-slate-300">
                          No bookings
                        </div>
                      ) : (
                        dayApts.map((apt) => (
                          <button
                            key={apt.id}
                            type="button"
                            onClick={() => setSelectedApt(apt)}
                            className={cn(
                              "w-full rounded-lg border p-2 text-left text-[11px] transition-all space-y-0.5",
                              APPOINTMENT_STATUS_META[apt.status].calendarClass
                            )}
                          >
                            <div className="flex items-center justify-between gap-1 font-mono font-semibold">
                              <span>{formatTimeShort(apt.scheduledStart)}</span>
                              <span className="text-[10px] opacity-75">
                                {apt.branch.code}
                              </span>
                            </div>
                            <div className="font-semibold truncate text-xs">
                              {apt.patientName}
                            </div>
                            <div className="truncate opacity-80">
                              {apt.doctorName}
                            </div>
                            <div className="truncate text-[10px] opacity-75">
                              {APPOINTMENT_TYPE_LABELS[apt.type]}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : view === "month" ? (
        /* MONTHLY CALENDAR GRID */
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <div className="grid grid-cols-7 min-w-[820px] border-b bg-muted/40">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div
                  key={d}
                  className="py-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 min-w-[820px] divide-x divide-y">
              {monthDays.map((day) => {
                const inMonth = day.getMonth() === anchorDate.getMonth();
                const isToday = sameDay(day, today);
                const dayApts = appointments.filter((a) =>
                  sameDay(new Date(a.scheduledStart), day)
                );
                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      "min-h-[115px] p-2 space-y-1",
                      !inMonth ? "bg-slate-50/70 text-slate-400" : "bg-white"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(day);
                          setView("day");
                        }}
                        className={cn(
                          "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold hover:bg-slate-100",
                          isToday && "bg-teal-700 text-white hover:bg-teal-800"
                        )}
                      >
                        {day.getDate()}
                      </button>
                      {dayApts.length > 0 && (
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {dayApts.length}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {dayApts.slice(0, 3).map((apt) => (
                        <button
                          key={apt.id}
                          type="button"
                          onClick={() => setSelectedApt(apt)}
                          className={cn(
                            "w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium",
                            APPOINTMENT_STATUS_META[apt.status].calendarClass
                          )}
                        >
                          {formatTimeShort(apt.scheduledStart)} {apt.patientName}
                        </button>
                      ))}
                      {dayApts.length > 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAnchorDate(day);
                            setView("day");
                          }}
                          className="text-[10px] font-medium text-teal-700 hover:underline pl-1"
                        >
                          +{dayApts.length - 3} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : appointments.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No appointments found"
          description="Adjust your branch, doctor, or status filters or book a new appointment."
        />
      ) : (
        /* LIST VIEW */
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code & Schedule</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((apt) => (
                  <TableRow key={apt.id}>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {apt.appointmentCode}
                      </div>
                      <div className="text-muted-foreground">
                        {formatDateTime(apt.scheduledStart)} ({apt.durationMinutes}m)
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Link
                        href={`/patients/${apt.patientId}`}
                        className="font-medium text-teal-700 hover:underline"
                      >
                        {apt.patientName}
                      </Link>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {apt.patient.patientCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs font-medium text-slate-800">
                      {apt.doctorName}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {apt.branch.code}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {APPOINTMENT_TYPE_LABELS[apt.type]}
                      {apt.isWalkIn && (
                        <Badge variant="info" className="ml-1.5 text-[10px]">
                          Walk-in
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={APPOINTMENT_STATUS_META[apt.status].badgeClass}
                      >
                        {APPOINTMENT_STATUS_META[apt.status].label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedApt(apt)}
                      >
                        Manage
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* BOOK / WALK-IN APPOINTMENT DIALOG */}
      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {bookForm.isWalkIn
                ? "Register Walk-in Appointment"
                : "Book Dental Appointment"}
            </DialogTitle>
            <DialogDescription>
              Real-time slot validation prevents doctor double-booking and enforces branch-specific schedules and leave blocks.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateAppointment} className="space-y-4">
            {bookError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{bookError}</AlertDescription>
              </Alert>
            )}

            <div className="flex items-center justify-between rounded-xl border bg-slate-50 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
                <Footprints className="h-4 w-4 text-teal-700" />
                Walk-in Patient (Immediate Check-in)
              </div>
              <Switch
                checked={bookForm.isWalkIn}
                onCheckedChange={(v) =>
                  setBookForm((s) => ({ ...s, isWalkIn: v }))
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Clinic Branch *</Label>
                <Select
                  value={bookForm.branchId}
                  onValueChange={(v) =>
                    setBookForm((s) => ({ ...s, branchId: v, slotStartIso: "" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select branch" />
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

              <div className="space-y-1.5">
                <Label className="flex items-center justify-between">
                  <span>Doctor *</span>
                  {selectedBookDoctorBranchFee !== undefined && (
                    <span className="text-[11px] font-mono text-teal-700">
                      Fee: {formatCurrency(selectedBookDoctorBranchFee, currency)}
                    </span>
                  )}
                </Label>
                <Select
                  value={bookForm.doctorId}
                  onValueChange={(v) =>
                    setBookForm((s) => ({ ...s, doctorId: v, slotStartIso: "" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select branch doctor" />
                  </SelectTrigger>
                  <SelectContent>
                    {doctorsForBookBranch.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.fullName} · {d.specialization}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Centralized Patient Picker */}
            <div className="space-y-1.5">
              <Label>Centralized Patient Record *</Label>
              <Input
                placeholder="Filter patients by name, PAT-ID, or phone..."
                value={patientQuery}
                onChange={(e) => setPatientQuery(e.target.value)}
                className="h-8 text-xs mb-1.5"
              />
              <Select
                value={bookForm.patientId}
                onValueChange={(v) => setBookForm((s) => ({ ...s, patientId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select patient" />
                </SelectTrigger>
                <SelectContent>
                  {filteredPatientsForBooking.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.fullName} ({p.patientCode}) · {p.phone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Appointment Type *</Label>
                <Select
                  value={bookForm.type}
                  onValueChange={(v) => {
                    const code = v as AppointmentTypeCode;
                    setBookForm((s) => ({
                      ...s,
                      type: code,
                      durationMinutes: DEFAULT_TYPE_DURATIONS[code] ?? 30,
                      slotStartIso: "",
                    }));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(APPOINTMENT_TYPE_LABELS) as AppointmentTypeCode[]).map(
                      (code) => (
                        <SelectItem key={code} value={code}>
                          {APPOINTMENT_TYPE_LABELS[code]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Date *</Label>
                <Input
                  type="date"
                  required
                  value={bookForm.date}
                  onChange={(e) =>
                    setBookForm((s) => ({
                      ...s,
                      date: e.target.value,
                      slotStartIso: "",
                    }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label>Duration (min)</Label>
                <Select
                  value={String(bookForm.durationMinutes)}
                  onValueChange={(v) =>
                    setBookForm((s) => ({
                      ...s,
                      durationMinutes: Number(v),
                      slotStartIso: "",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15">15 min</SelectItem>
                    <SelectItem value="20">20 min</SelectItem>
                    <SelectItem value="30">30 min</SelectItem>
                    <SelectItem value="45">45 min</SelectItem>
                    <SelectItem value="60">60 min</SelectItem>
                    <SelectItem value="90">90 min</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Available Time Slots */}
            <div className="space-y-2 rounded-xl border bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {bookForm.isWalkIn
                    ? "Select Available Slot or Walk-in Start Time"
                    : "Available Time Slots *"}
                </span>
                {loadingSlots && (
                  <span className="inline-flex items-center gap-1 text-teal-700">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Loading slots...
                  </span>
                )}
              </div>

              {bookForm.isWalkIn && (
                <div className="flex items-center gap-2 pb-2">
                  <Label className="text-xs whitespace-nowrap">
                    Walk-in Time:
                  </Label>
                  <Input
                    type="time"
                    value={bookForm.walkInTime}
                    onChange={(e) =>
                      setBookForm((s) => ({
                        ...s,
                        walkInTime: e.target.value,
                        slotStartIso: "",
                      }))
                    }
                    className="h-8 w-32 bg-white text-xs"
                  />
                </div>
              )}

              {bookSlots?.isOnLeave ? (
                <Alert variant="warning">
                  <AlertDescription>
                    Selected doctor is on approved leave on {bookForm.date}.
                  </AlertDescription>
                </Alert>
              ) : !bookSlots || !bookSlots.isWorkingDay ? (
                <p className="text-xs text-muted-foreground">
                  Doctor is not scheduled to work at this branch on {bookForm.date}.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto">
                  {bookSlots.slots.map((slot) => {
                    const selected = bookForm.slotStartIso === slot.startIso;
                    return (
                      <button
                        key={slot.startIso}
                        type="button"
                        disabled={slot.status !== "AVAILABLE"}
                        onClick={() =>
                          setBookForm((s) => ({ ...s, slotStartIso: slot.startIso }))
                        }
                        className={cn(
                          "rounded-md border px-2 py-1.5 text-xs font-mono transition-all",
                          selected
                            ? "border-teal-700 bg-teal-700 text-white font-semibold"
                            : slot.status === "AVAILABLE"
                              ? "border-emerald-200 bg-white text-slate-800 hover:border-teal-400 hover:bg-teal-50"
                              : "border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed"
                        )}
                      >
                        {slot.startTime}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Reason for Visit</Label>
              <Input
                placeholder="e.g. Toothache upper molar, aligner checkup..."
                value={bookForm.reason}
                onChange={(e) => setBookForm((s) => ({ ...s, reason: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Reception / Clinical Notes</Label>
              <Textarea
                rows={2}
                value={bookForm.notes}
                onChange={(e) => setBookForm((s) => ({ ...s, notes: e.target.value }))}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBookOpen(false)}
                disabled={bookingSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={bookingSubmitting}>
                {bookingSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {bookForm.isWalkIn ? "Register Walk-in" : "Confirm Booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* APPOINTMENT DETAIL & STATUS WORKFLOW DIALOG */}
      <Dialog
        open={Boolean(selectedApt)}
        onOpenChange={(open) => !open && setSelectedApt(null)}
      >
        <DialogContent className="max-w-xl">
          {selectedApt && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle>{selectedApt.appointmentCode}</DialogTitle>
                  <Badge
                    variant="outline"
                    className={
                      APPOINTMENT_STATUS_META[selectedApt.status].badgeClass
                    }
                  >
                    {APPOINTMENT_STATUS_META[selectedApt.status].label}
                  </Badge>
                  {selectedApt.isWalkIn && <Badge variant="info">Walk-in</Badge>}
                </div>
                <DialogDescription>
                  {APPOINTMENT_TYPE_LABELS[selectedApt.type]} ·{" "}
                  {formatDateTime(selectedApt.scheduledStart)} (
                  {selectedApt.durationMinutes} min)
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2 rounded-xl border bg-slate-50/70 p-3.5 text-xs">
                  <div className="space-y-1">
                    <div className="text-muted-foreground flex items-center gap-1">
                      <UserRound className="h-3.5 w-3.5" /> Patient
                    </div>
                    <Link
                      href={`/patients/${selectedApt.patientId}`}
                      className="font-semibold text-teal-700 hover:underline block"
                    >
                      {selectedApt.patientName} ({selectedApt.patient.patientCode})
                    </Link>
                    <div className="text-muted-foreground">
                      {selectedApt.patient.phone}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-muted-foreground flex items-center gap-1">
                      <Stethoscope className="h-3.5 w-3.5" /> Doctor & Branch
                    </div>
                    <div className="font-semibold text-slate-900">
                      {selectedApt.doctorName}
                    </div>
                    <div className="text-muted-foreground flex items-center gap-1">
                      <Building2 className="h-3 w-3" />
                      {selectedApt.branch.name} ({selectedApt.branch.code})
                    </div>
                  </div>
                </div>

                {selectedApt.reason && (
                  <div className="text-xs">
                    <span className="font-semibold text-slate-700">Reason: </span>
                    <span className="text-slate-600">{selectedApt.reason}</span>
                  </div>
                )}
                {selectedApt.notes && (
                  <div className="text-xs rounded-lg border p-2.5 bg-white text-slate-600">
                    {selectedApt.notes}
                  </div>
                )}
                {selectedApt.cancellationReason && (
                  <Alert variant="destructive">
                    <AlertDescription className="text-xs">
                      Cancellation reason: {selectedApt.cancellationReason}
                    </AlertDescription>
                  </Alert>
                )}

                {/* Validated Status Transitions */}
                {!isTerminalAppointmentStatus(selectedApt.status) && (
                  <div className="space-y-2 border-t pt-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Actions & Status Transitions
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canManageStatus &&
                        ALLOWED_STATUS_TRANSITIONS[selectedApt.status]
                          .filter((st) => st !== "CANCELLED")
                          .map((nextStatus) => (
                            <Button
                              key={nextStatus}
                              size="sm"
                              variant={
                                nextStatus === "NO_SHOW" ? "outline" : "default"
                              }
                              disabled={transitioning}
                              onClick={() => handleStatusTransition(nextStatus)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark {APPOINTMENT_STATUS_META[nextStatus].label}
                            </Button>
                          ))}

                      {canEdit && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRescheduleDate(
                              toDateInputValue(new Date(selectedApt.scheduledStart))
                            );
                            setRescheduleSlotIso("");
                            setRescheduleReason("");
                            setRescheduleOpen(true);
                          }}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Reschedule
                        </Button>
                      )}

                      {canCancel &&
                        ALLOWED_STATUS_TRANSITIONS[selectedApt.status].includes(
                          "CANCELLED"
                        ) && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              setCancellationReason("");
                              setCancelDialogOpen(true);
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel Appointment
                          </Button>
                        )}
                    </div>
                  </div>
                )}

                {/* Status History */}
                {selectedApt.statusHistory?.length > 0 && (
                  <div className="space-y-1.5 border-t pt-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Status History
                    </div>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {selectedApt.statusHistory.map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between text-[11px] rounded border px-2.5 py-1.5"
                        >
                          <span>
                            {h.fromStatus ? `${h.fromStatus} → ` : ""}
                            <strong className="text-slate-800">{h.toStatus}</strong>
                            {h.reason ? ` — ${h.reason}` : ""}
                          </span>
                          <span className="text-muted-foreground whitespace-nowrap ml-2">
                            {formatDateTime(h.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* CANCELLATION CONFIRMATION DIALOG */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Appointment {selectedApt?.appointmentCode}?</DialogTitle>
            <DialogDescription>
              Provide a reason for cancellation. The doctor&apos;s time slot will immediately become available again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancel-reason">Cancellation Reason *</Label>
            <Textarea
              id="cancel-reason"
              rows={3}
              required
              placeholder="e.g. Patient requested cancellation due to schedule conflict"
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCancelDialogOpen(false)}
              disabled={transitioning}
            >
              Keep Appointment
            </Button>
            <Button
              variant="destructive"
              disabled={transitioning || cancellationReason.trim().length < 3}
              onClick={() =>
                handleStatusTransition("CANCELLED", cancellationReason.trim())
              }
            >
              {transitioning && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RESCHEDULE DIALOG */}
      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Reschedule {selectedApt?.appointmentCode}
            </DialogTitle>
            <DialogDescription>
              Choose a new date and open slot for {selectedApt?.doctorName} at{" "}
              {selectedApt?.branch.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReschedule} className="space-y-4">
            <div className="space-y-1.5">
              <Label>New Date *</Label>
              <Input
                type="date"
                required
                value={rescheduleDate}
                onChange={(e) => {
                  setRescheduleDate(e.target.value);
                  setRescheduleSlotIso("");
                }}
              />
            </div>

            <div className="space-y-2 rounded-xl border bg-slate-50/70 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Available Slots *
                </span>
                {loadingRescheduleSlots && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
                )}
              </div>
              {rescheduleSlots?.isOnLeave ? (
                <p className="text-xs text-amber-800">Doctor is on leave this day.</p>
              ) : !rescheduleSlots || !rescheduleSlots.isWorkingDay ? (
                <p className="text-xs text-muted-foreground">
                  Doctor has no working schedule on this date.
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 max-h-40 overflow-y-auto">
                  {rescheduleSlots.slots.map((slot) => {
                    const selected = rescheduleSlotIso === slot.startIso;
                    return (
                      <button
                        key={slot.startIso}
                        type="button"
                        disabled={slot.status !== "AVAILABLE"}
                        onClick={() => setRescheduleSlotIso(slot.startIso)}
                        className={cn(
                          "rounded-md border px-2 py-1.5 text-xs font-mono",
                          selected
                            ? "border-teal-700 bg-teal-700 text-white font-semibold"
                            : slot.status === "AVAILABLE"
                              ? "border-emerald-200 bg-white hover:border-teal-400"
                              : "border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed"
                        )}
                      >
                        {slot.startTime}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Reschedule Reason (Optional)</Label>
              <Input
                placeholder="e.g. Patient requested afternoon slot"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleOpen(false)}
                disabled={rescheduling}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={rescheduling || !rescheduleSlotIso}>
                {rescheduling && <Loader2 className="h-4 w-4 animate-spin" />}
                Save New Time
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CalendarOff,
  Save,
  Plus,
  XCircle,
  Loader2,
  Phone,
  Mail,
  Award,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatCurrency, formatDateTime } from "@/lib/utils";
import {
  APPOINTMENT_STATUS_META,
  APPOINTMENT_TYPE_LABELS,
} from "@/modules/appointments/status-machine";
import type { AppointmentStatus, AppointmentTypeCode } from "@prisma/client";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

interface ScheduleDayDraft {
  dayOfWeek: number;
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStartTime: string;
  breakEndTime: string;
  slotDurationMinutes: number;
}

export interface DoctorProfileData {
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
  doctorBranches: {
    id: string;
    branchId: string;
    consultationFee: number;
    slotDurationMinutes: number;
    isPrimary: boolean;
    isActive: boolean;
    branch: { id: string; code: string; name: string; city: string };
  }[];
  schedules: {
    id: string;
    branchId: string;
    dayOfWeek: number;
    isWorking: boolean;
    startTime: string;
    endTime: string;
    breakStartTime: string | null;
    breakEndTime: string | null;
    slotDurationMinutes: number;
  }[];
  leaves: {
    id: string;
    branchId: string | null;
    startDate: string | Date;
    endDate: string | Date;
    leaveType: string;
    status: string;
    reason: string | null;
    branch: { id: string; code: string; name: string } | null;
  }[];
  appointments: {
    id: string;
    appointmentCode: string;
    type: AppointmentTypeCode;
    status: AppointmentStatus;
    scheduledStart: string | Date;
    durationMinutes: number;
    branch: { id: string; code: string; name: string };
    patient: { id: string; patientCode: string; firstName: string; lastName: string };
  }[];
}

interface DoctorProfileProps {
  doctor: DoctorProfileData;
  authorizedBranchIds: string[];
  allBranchesAccess: boolean;
  currency: string;
  canManageSchedules: boolean;
}

function buildScheduleDraft(
  schedules: DoctorProfileData["schedules"],
  branchId: string,
  defaultSlot: number
): ScheduleDayDraft[] {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
    const existing = schedules.find(
      (s) => s.branchId === branchId && s.dayOfWeek === dayOfWeek
    );
    return {
      dayOfWeek,
      isWorking: existing ? existing.isWorking : false,
      startTime: existing?.startTime ?? "09:00",
      endTime: existing?.endTime ?? "17:00",
      breakStartTime: existing?.breakStartTime ?? "13:00",
      breakEndTime: existing?.breakEndTime ?? "14:00",
      slotDurationMinutes: existing?.slotDurationMinutes ?? defaultSlot,
    };
  });
}

export function DoctorProfile({
  doctor: initialDoctor,
  authorizedBranchIds,
  allBranchesAccess,
  currency,
  canManageSchedules,
}: DoctorProfileProps) {
  const router = useRouter();
  const [doctor, setDoctor] = React.useState(initialDoctor);

  const manageableBranches = React.useMemo(
    () =>
      doctor.doctorBranches.filter(
        (db) =>
          db.isActive &&
          (allBranchesAccess || authorizedBranchIds.includes(db.branchId))
      ),
    [doctor.doctorBranches, allBranchesAccess, authorizedBranchIds]
  );

  const [selectedBranchId, setSelectedBranchId] = React.useState(
    manageableBranches[0]?.branchId ?? doctor.doctorBranches[0]?.branchId ?? ""
  );

  const [daysDraft, setDaysDraft] = React.useState<ScheduleDayDraft[]>(() => {
    const branch = doctor.doctorBranches.find(
      (db) => db.branchId === selectedBranchId
    );
    return buildScheduleDraft(
      doctor.schedules,
      selectedBranchId,
      branch?.slotDurationMinutes ?? 30
    );
  });
  const [savingSchedule, setSavingSchedule] = React.useState(false);

  // Leave form
  const [leaveForm, setLeaveForm] = React.useState({
    branchId: allBranchesAccess ? "ALL_BRANCHES" : (manageableBranches[0]?.branchId ?? ""),
    startDate: "",
    endDate: "",
    leaveType: "ANNUAL",
    reason: "",
  });
  const [savingLeave, setSavingLeave] = React.useState(false);

  React.useEffect(() => {
    const branch = doctor.doctorBranches.find(
      (db) => db.branchId === selectedBranchId
    );
    setDaysDraft(
      buildScheduleDraft(
        doctor.schedules,
        selectedBranchId,
        branch?.slotDurationMinutes ?? 30
      )
    );
  }, [selectedBranchId, doctor]);

  async function refreshDoctor() {
    const res = await fetch(`/api/doctors/${doctor.id}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setDoctor(json.doctor);
    }
    router.refresh();
  }

  function updateDay(dayOfWeek: number, patch: Partial<ScheduleDayDraft>) {
    setDaysDraft((prev) =>
      prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d))
    );
  }

  async function handleSaveSchedule() {
    if (!selectedBranchId) return;
    setSavingSchedule(true);
    try {
      const res = await fetch(`/api/doctors/${doctor.id}/schedules`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranchId,
          days: daysDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to save schedule");
      toast.success("Branch weekly schedule saved");
      await refreshDoctor();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save schedule");
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleAddLeave(e: React.FormEvent) {
    e.preventDefault();
    setSavingLeave(true);
    try {
      const res = await fetch(`/api/doctors/${doctor.id}/leaves`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId:
            leaveForm.branchId === "ALL_BRANCHES" ? null : leaveForm.branchId,
          startDate: leaveForm.startDate,
          endDate: leaveForm.endDate,
          leaveType: leaveForm.leaveType,
          reason: leaveForm.reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to add leave");
      toast.success("Doctor leave scheduled");
      setLeaveForm((s) => ({ ...s, startDate: "", endDate: "", reason: "" }));
      await refreshDoctor();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not schedule leave");
    } finally {
      setSavingLeave(false);
    }
  }

  async function handleCancelLeave(leaveId: string) {
    try {
      const res = await fetch(`/api/doctors/${doctor.id}/leaves/${leaveId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Cancel failed");
      toast.success("Leave cancelled");
      await refreshDoctor();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel leave");
    }
  }

  const canEditSelectedBranch =
    canManageSchedules &&
    (allBranchesAccess || authorizedBranchIds.includes(selectedBranchId));

  return (
    <div className="space-y-6">
      <PageHeader
        title={doctor.fullName}
        description={`${doctor.specialization} · ${doctor.qualifications}`}
        badge={
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="font-mono">
              {doctor.doctorCode}
            </Badge>
            <Badge
              variant={
                doctor.status === "ACTIVE"
                  ? "success"
                  : doctor.status === "ON_LEAVE"
                    ? "warning"
                    : "secondary"
              }
            >
              {doctor.status.replace("_", " ")}
            </Badge>
          </div>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/doctors">
              <ArrowLeft className="h-4 w-4" />
              All Doctors
            </Link>
          </Button>
        }
      />

      <Tabs defaultValue="schedules" className="space-y-4">
        <TabsList>
          <TabsTrigger value="schedules">Branch Schedules</TabsTrigger>
          <TabsTrigger value="leaves">
            Leave Management ({doctor.leaves.filter((l) => l.status === "APPROVED").length})
          </TabsTrigger>
          <TabsTrigger value="overview">Profile & Appointments</TabsTrigger>
        </TabsList>

        {/* BRANCH-SPECIFIC WEEKLY SCHEDULES */}
        <TabsContent value="schedules" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-teal-700" />
                  Branch-Specific Working Hours & Break Times
                </CardTitle>
                <CardDescription className="mt-1">
                  Doctors can maintain separate days, hours, breaks, and consultation fees at each assigned branch.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={selectedBranchId}
                  onValueChange={setSelectedBranchId}
                >
                  <SelectTrigger className="w-[240px]">
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {doctor.doctorBranches.map((db) => (
                      <SelectItem key={db.branchId} value={db.branchId}>
                        {db.branch.name} ({db.branch.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {canEditSelectedBranch && (
                  <Button
                    onClick={handleSaveSchedule}
                    disabled={savingSchedule}
                  >
                    {savingSchedule ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Schedule
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Day</TableHead>
                    <TableHead>Working</TableHead>
                    <TableHead>Start Time</TableHead>
                    <TableHead>End Time</TableHead>
                    <TableHead>Break Start</TableHead>
                    <TableHead>Break End</TableHead>
                    <TableHead>Slot</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {daysDraft.map((day) => (
                    <TableRow
                      key={day.dayOfWeek}
                      className={!day.isWorking ? "opacity-60 bg-slate-50/50" : undefined}
                    >
                      <TableCell className="font-medium text-slate-900">
                        {DAY_NAMES[day.dayOfWeek]}
                      </TableCell>
                      <TableCell>
                        <Switch
                          disabled={!canEditSelectedBranch}
                          checked={day.isWorking}
                          onCheckedChange={(v) =>
                            updateDay(day.dayOfWeek, { isWorking: v })
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="time"
                          disabled={!canEditSelectedBranch || !day.isWorking}
                          value={day.startTime}
                          onChange={(e) =>
                            updateDay(day.dayOfWeek, { startTime: e.target.value })
                          }
                          className="h-8 w-28 text-xs"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="time"
                          disabled={!canEditSelectedBranch || !day.isWorking}
                          value={day.endTime}
                          onChange={(e) =>
                            updateDay(day.dayOfWeek, { endTime: e.target.value })
                          }
                          className="h-8 w-28 text-xs"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="time"
                          disabled={!canEditSelectedBranch || !day.isWorking}
                          value={day.breakStartTime}
                          onChange={(e) =>
                            updateDay(day.dayOfWeek, {
                              breakStartTime: e.target.value,
                            })
                          }
                          className="h-8 w-28 text-xs"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="time"
                          disabled={!canEditSelectedBranch || !day.isWorking}
                          value={day.breakEndTime}
                          onChange={(e) =>
                            updateDay(day.dayOfWeek, {
                              breakEndTime: e.target.value,
                            })
                          }
                          className="h-8 w-28 text-xs"
                        />
                      </TableCell>
                      <TableCell>
                        <Select
                          disabled={!canEditSelectedBranch || !day.isWorking}
                          value={String(day.slotDurationMinutes)}
                          onValueChange={(v) =>
                            updateDay(day.dayOfWeek, {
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
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* LEAVE MANAGEMENT */}
        <TabsContent value="leaves" className="grid gap-6 lg:grid-cols-3">
          {canManageSchedules && (
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarOff className="h-4 w-4 text-teal-700" />
                  Schedule Doctor Leave
                </CardTitle>
                <CardDescription>
                  Automatically blocks appointment slot booking during approved leave dates.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddLeave} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label>Applies To</Label>
                    <Select
                      value={leaveForm.branchId}
                      onValueChange={(v) =>
                        setLeaveForm((s) => ({ ...s, branchId: v }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {allBranchesAccess && (
                          <SelectItem value="ALL_BRANCHES">
                            All Assigned Branches
                          </SelectItem>
                        )}
                        {manageableBranches.map((db) => (
                          <SelectItem key={db.branchId} value={db.branchId}>
                            {db.branch.name} ({db.branch.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Start Date *</Label>
                      <Input
                        type="date"
                        required
                        value={leaveForm.startDate}
                        onChange={(e) =>
                          setLeaveForm((s) => ({ ...s, startDate: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>End Date *</Label>
                      <Input
                        type="date"
                        required
                        value={leaveForm.endDate}
                        onChange={(e) =>
                          setLeaveForm((s) => ({ ...s, endDate: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Leave Type</Label>
                    <Select
                      value={leaveForm.leaveType}
                      onValueChange={(v) =>
                        setLeaveForm((s) => ({ ...s, leaveType: v }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ANNUAL">Annual Leave</SelectItem>
                        <SelectItem value="SICK">Sick Leave</SelectItem>
                        <SelectItem value="CONFERENCE">Conference / CME</SelectItem>
                        <SelectItem value="EMERGENCY">Emergency</SelectItem>
                        <SelectItem value="OTHER">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Reason</Label>
                    <Input
                      placeholder="Optional note"
                      value={leaveForm.reason}
                      onChange={(e) =>
                        setLeaveForm((s) => ({ ...s, reason: e.target.value }))
                      }
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={savingLeave}>
                    {savingLeave ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    Add Leave Block
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={canManageSchedules ? "lg:col-span-2" : "lg:col-span-3"}>
            <CardHeader>
              <CardTitle>Scheduled Leaves</CardTitle>
            </CardHeader>
            <CardContent>
              {doctor.leaves.length === 0 ? (
                <EmptyState
                  icon={CalendarOff}
                  title="No leave blocks scheduled"
                  description="Approved leave blocks automatically mark doctor slots as unavailable on the appointment calendar."
                />
              ) : (
                <div className="space-y-2.5">
                  {doctor.leaves.map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-3.5 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">{l.leaveType}</Badge>
                          <Badge
                            variant={
                              l.status === "APPROVED"
                                ? "warning"
                                : l.status === "CANCELLED"
                                  ? "secondary"
                                  : "info"
                            }
                          >
                            {l.status}
                          </Badge>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {l.branch ? l.branch.code : "ALL BRANCHES"}
                          </Badge>
                        </div>
                        <div className="font-medium text-slate-900">
                          {new Date(l.startDate).toLocaleDateString("en-PK")} →{" "}
                          {new Date(l.endDate).toLocaleDateString("en-PK")}
                        </div>
                        {l.reason && (
                          <div className="text-muted-foreground">{l.reason}</div>
                        )}
                      </div>
                      {canManageSchedules && l.status === "APPROVED" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleCancelLeave(l.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel Leave
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* OVERVIEW & RECENT APPOINTMENTS */}
        <TabsContent value="overview" className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Doctor Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-slate-700">
                <Award className="h-4 w-4 text-teal-600" />
                <span>{doctor.qualifications}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400" />
                <span>{doctor.phone}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="h-4 w-4 text-slate-400" />
                <span>{doctor.email}</span>
              </div>
              {doctor.licenseNumber && (
                <div className="text-xs text-muted-foreground">
                  License: <span className="font-mono text-slate-800">{doctor.licenseNumber}</span>
                </div>
              )}
              {doctor.bio && (
                <p className="text-xs text-muted-foreground border-t pt-3">
                  {doctor.bio}
                </p>
              )}

              <div className="border-t pt-3 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" />
                  Branch Fee Schedule
                </div>
                {doctor.doctorBranches.map((db) => (
                  <div
                    key={db.id}
                    className="flex items-center justify-between text-xs rounded-lg border px-2.5 py-2"
                  >
                    <span>
                      {db.branch.name} ({db.branch.code})
                    </span>
                    <span className="font-mono font-semibold text-teal-800">
                      {formatCurrency(db.consultationFee, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Recent & Upcoming Appointments</CardTitle>
              <CardDescription>
                Scoped to branches you are authorized to access
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {doctor.appointments.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={CalendarClock}
                    title="No upcoming appointments"
                    description="Scheduled appointments for this doctor in your authorized branches will appear here."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date & Time</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {doctor.appointments.map((apt) => (
                      <TableRow key={apt.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDateTime(apt.scheduledStart)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Link
                            href={`/patients/${apt.patient.id}`}
                            className="font-medium text-teal-700 hover:underline"
                          >
                            {apt.patient.firstName} {apt.patient.lastName}
                          </Link>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {apt.patient.patientCode}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {apt.branch.code}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {APPOINTMENT_TYPE_LABELS[apt.type]}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={APPOINTMENT_STATUS_META[apt.status].badgeClass}
                          >
                            {APPOINTMENT_STATUS_META[apt.status].label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

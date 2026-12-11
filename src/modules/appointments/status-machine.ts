import type { AppointmentStatus, AppointmentTypeCode } from "@prisma/client";
import { ValidationError } from "@/lib/errors";

export const ALLOWED_STATUS_TRANSITIONS: Record<
  AppointmentStatus,
  AppointmentStatus[]
> = {
  SCHEDULED: ["CONFIRMED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["IN_CONSULTATION", "CANCELLED", "NO_SHOW"],
  IN_CONSULTATION: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const APPOINTMENT_STATUS_META: Record<
  AppointmentStatus,
  {
    label: string;
    badgeClass: string;
    calendarClass: string;
    dotClass: string;
  }
> = {
  SCHEDULED: {
    label: "Scheduled",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
    calendarClass: "bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100",
    dotClass: "bg-sky-500",
  },
  CONFIRMED: {
    label: "Confirmed",
    badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
    calendarClass: "bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100",
    dotClass: "bg-teal-600",
  },
  CHECKED_IN: {
    label: "Checked-in",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
    calendarClass:
      "bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100",
    dotClass: "bg-indigo-600",
  },
  IN_CONSULTATION: {
    label: "In Consultation",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-900",
    calendarClass:
      "bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100",
    dotClass: "bg-amber-500",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    calendarClass:
      "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100",
    dotClass: "bg-emerald-600",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
    calendarClass: "bg-rose-50/70 border-rose-200 text-rose-800 line-through opacity-75",
    dotClass: "bg-rose-500",
  },
  NO_SHOW: {
    label: "No-show",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-700",
    calendarClass: "bg-slate-100 border-slate-300 text-slate-700 opacity-80",
    dotClass: "bg-slate-500",
  },
};

export const APPOINTMENT_TYPE_LABELS: Record<AppointmentTypeCode, string> = {
  INITIAL_CONSULTATION: "Initial Consultation",
  FOLLOW_UP: "Follow-up",
  DENTAL_EXAMINATION: "Dental Examination",
  CLEANING: "Scaling & Cleaning",
  ROOT_CANAL: "Root Canal",
  EXTRACTION: "Extraction",
  OTHER_PROCEDURE: "Other Procedure",
};

export const DEFAULT_TYPE_DURATIONS: Record<AppointmentTypeCode, number> = {
  INITIAL_CONSULTATION: 30,
  FOLLOW_UP: 20,
  DENTAL_EXAMINATION: 30,
  CLEANING: 45,
  ROOT_CANAL: 60,
  EXTRACTION: 45,
  OTHER_PROCEDURE: 30,
};

export function canTransitionAppointmentStatus(
  from: AppointmentStatus,
  to: AppointmentStatus
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function validateStatusTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
  cancellationReason?: string | null
): void {
  if (from === to) {
    throw new ValidationError(`Appointment is already in "${APPOINTMENT_STATUS_META[to].label}" status.`);
  }
  if (!canTransitionAppointmentStatus(from, to)) {
    const allowed = ALLOWED_STATUS_TRANSITIONS[from]
      .map((s) => APPOINTMENT_STATUS_META[s].label)
      .join(", ");
    throw new ValidationError(
      allowed
        ? `Invalid status transition from "${APPOINTMENT_STATUS_META[from].label}" to "${APPOINTMENT_STATUS_META[to].label}". Allowed next statuses: ${allowed}.`
        : `Appointment in "${APPOINTMENT_STATUS_META[from].label}" status is final and cannot be changed.`
    );
  }
  if (to === "CANCELLED" && (!cancellationReason || cancellationReason.trim().length < 3)) {
    throw new ValidationError("Please provide a cancellation reason (at least 3 characters).");
  }
}

export function isTerminalAppointmentStatus(status: AppointmentStatus): boolean {
  return status === "COMPLETED" || status === "CANCELLED" || status === "NO_SHOW";
}

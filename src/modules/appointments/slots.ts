export interface ScheduleWindow {
  isWorking: boolean;
  startTime: string; // "09:00"
  endTime: string; // "17:00"
  breakStartTime?: string | null;
  breakEndTime?: string | null;
  slotDurationMinutes: number;
}

export interface OccupiedInterval {
  id: string;
  appointmentCode?: string;
  patientName?: string;
  start: Date;
  end: Date;
}

export interface ComputedTimeSlot {
  startTime: string; // "09:00"
  endTime: string; // "09:30"
  startIso: string;
  endIso: string;
  status: "AVAILABLE" | "BOOKED" | "BREAK" | "ON_LEAVE";
  occupiedBy?: {
    id: string;
    appointmentCode?: string;
    patientName?: string;
  };
}

export function parseHHMM(hhmm: string): { hours: number; minutes: number } {
  const [h, m] = hhmm.split(":").map(Number);
  return { hours: h || 0, minutes: m || 0 };
}

export function formatHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function buildLocalDateTime(dateStr: string, totalMinutes: number): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

export function generateDayTimeSlots(params: {
  dateStr: string; // YYYY-MM-DD
  schedule: ScheduleWindow | null;
  durationMinutes?: number;
  occupied: OccupiedInterval[];
  isOnLeave: boolean;
}): ComputedTimeSlot[] {
  const { dateStr, schedule, occupied, isOnLeave } = params;
  if (!schedule || !schedule.isWorking) {
    return [];
  }

  const startParsed = parseHHMM(schedule.startTime);
  const endParsed = parseHHMM(schedule.endTime);
  const startMin = startParsed.hours * 60 + startParsed.minutes;
  const endMin = endParsed.hours * 60 + endParsed.minutes;

  const breakStartMin = schedule.breakStartTime
    ? (() => {
        const p = parseHHMM(schedule.breakStartTime!);
        return p.hours * 60 + p.minutes;
      })()
    : null;
  const breakEndMin = schedule.breakEndTime
    ? (() => {
        const p = parseHHMM(schedule.breakEndTime!);
        return p.hours * 60 + p.minutes;
      })()
    : null;

  const step = Math.max(10, schedule.slotDurationMinutes || 30);
  const duration = Math.max(10, params.durationMinutes || step);
  const slots: ComputedTimeSlot[] = [];

  for (let t = startMin; t + duration <= endMin; t += step) {
    const slotEnd = t + duration;
    const slotStartDate = buildLocalDateTime(dateStr, t);
    const slotEndDate = buildLocalDateTime(dateStr, slotEnd);

    const overlapsBreak =
      breakStartMin !== null &&
      breakEndMin !== null &&
      t < breakEndMin &&
      slotEnd > breakStartMin;

    const overlappingBooking = occupied.find(
      (b) => b.start < slotEndDate && b.end > slotStartDate
    );

    let status: ComputedTimeSlot["status"] = "AVAILABLE";
    if (isOnLeave) {
      status = "ON_LEAVE";
    } else if (overlapsBreak) {
      status = "BREAK";
    } else if (overlappingBooking) {
      status = "BOOKED";
    }

    slots.push({
      startTime: formatHHMM(t),
      endTime: formatHHMM(slotEnd),
      startIso: slotStartDate.toISOString(),
      endIso: slotEndDate.toISOString(),
      status,
      ...(overlappingBooking
        ? {
            occupiedBy: {
              id: overlappingBooking.id,
              appointmentCode: overlappingBooking.appointmentCode,
              patientName: overlappingBooking.patientName,
            },
          }
        : {}),
    });
  }

  return slots;
}

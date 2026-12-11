import type { AppointmentStatus, AppointmentTypeCode, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nextSequenceCode, recordAuditLog, type RequestMeta } from "@/lib/audit";
import {
  assertBranchAccess,
  resolveScopedBranchIds,
  type AuthContext,
} from "@/lib/permissions-core";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  DEFAULT_TYPE_DURATIONS,
  isTerminalAppointmentStatus,
  validateStatusTransition,
} from "./status-machine";
import { generateDayTimeSlots, parseHHMM } from "./slots";
import type {
  CreateAppointmentInput,
  RescheduleAppointmentInput,
  UpdateAppointmentNotesInput,
  UpdateAppointmentStatusInput,
} from "./schemas";

export interface AppointmentListFilters {
  branchId?: string;
  doctorId?: string;
  patientId?: string;
  status?: AppointmentStatus | "ALL";
  type?: AppointmentTypeCode | "ALL";
  from?: string;
  to?: string;
  search?: string;
}

function getDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getTimeInMinutes(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

async function validateDoctorScheduleAndConflicts(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    doctorId: string;
    branchId: string;
    patientId: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    isWalkIn: boolean;
    excludeAppointmentId?: string;
  }
) {
  const {
    organizationId,
    doctorId,
    branchId,
    patientId,
    scheduledStart,
    scheduledEnd,
    isWalkIn,
    excludeAppointmentId,
  } = params;

  // Acquire PostgreSQL transaction-scoped advisory lock per doctor+date
  // Serializes concurrent booking/rescheduling requests cleanly with zero race conditions!
  const lockKey = `davinci:apt:${doctorId}:${getDateKey(scheduledStart)}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

  // 1. Validate doctor assignment at this branch
  const doctorBranch = await tx.doctorBranch.findUnique({
    where: { doctorId_branchId: { doctorId, branchId } },
    include: { doctor: true, branch: true },
  });

  if (
    !doctorBranch ||
    !doctorBranch.isActive ||
    doctorBranch.doctor.organizationId !== organizationId
  ) {
    throw new ValidationError(
      "Selected doctor is not actively assigned to this branch."
    );
  }
  if (doctorBranch.doctor.status !== "ACTIVE") {
    throw new ValidationError(
      `Dr. ${doctorBranch.doctor.firstName} ${doctorBranch.doctor.lastName} is currently ${doctorBranch.doctor.status.toLowerCase()} and cannot accept appointments.`
    );
  }

  // 2. Check doctor leave overlap (branch-specific or all-branch leave)
  const activeLeave = await tx.doctorLeave.findFirst({
    where: {
      doctorId,
      status: "APPROVED",
      OR: [{ branchId: null }, { branchId }],
      startDate: { lte: scheduledEnd },
      endDate: { gte: scheduledStart },
    },
  });
  if (activeLeave) {
    throw new ConflictError(
      `Dr. ${doctorBranch.doctor.firstName} ${doctorBranch.doctor.lastName} is on approved ${activeLeave.leaveType.toLowerCase()} leave during the selected date.`
    );
  }

  // 3. Validate branch-specific weekly schedule & break window (for scheduled appointments)
  if (!isWalkIn) {
    const dayOfWeek = scheduledStart.getDay();
    const schedule = await tx.doctorSchedule.findUnique({
      where: {
        doctorId_branchId_dayOfWeek: { doctorId, branchId, dayOfWeek },
      },
    });

    if (!schedule || !schedule.isWorking) {
      throw new ValidationError(
        `Dr. ${doctorBranch.doctor.firstName} ${doctorBranch.doctor.lastName} does not have working hours at ${doctorBranch.branch.name} on this day.`
      );
    }

    const startMin = getTimeInMinutes(scheduledStart);
    const endMin = getTimeInMinutes(scheduledEnd);
    const workStart = parseHHMM(schedule.startTime);
    const workEnd = parseHHMM(schedule.endTime);
    const workStartMin = workStart.hours * 60 + workStart.minutes;
    const workEndMin = workEnd.hours * 60 + workEnd.minutes;

    if (startMin < workStartMin || endMin > workEndMin) {
      throw new ValidationError(
        `Selected slot is outside Dr. ${doctorBranch.doctor.firstName} ${doctorBranch.doctor.lastName}'s ${doctorBranch.branch.name} hours (${schedule.startTime} – ${schedule.endTime}).`
      );
    }

    if (schedule.breakStartTime && schedule.breakEndTime) {
      const bStart = parseHHMM(schedule.breakStartTime);
      const bEnd = parseHHMM(schedule.breakEndTime);
      const bStartMin = bStart.hours * 60 + bStart.minutes;
      const bEndMin = bEnd.hours * 60 + bEnd.minutes;
      if (startMin < bEndMin && endMin > bStartMin) {
        throw new ConflictError(
          `Selected time overlaps the doctor's scheduled break (${schedule.breakStartTime} – ${schedule.breakEndTime}).`
        );
      }
    }
  }

  // 4. Prevent doctor double-booking across ALL branches
  const doctorConflict = await tx.appointment.findFirst({
    where: {
      organizationId,
      doctorId,
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      scheduledStart: { lt: scheduledEnd },
      scheduledEnd: { gt: scheduledStart },
    },
    include: { branch: { select: { name: true } } },
  });

  if (doctorConflict) {
    throw new ConflictError(
      `Double-booking prevented: Dr. ${doctorBranch.doctor.firstName} ${doctorBranch.doctor.lastName} already has appointment ${doctorConflict.appointmentCode} (${doctorConflict.branch.name}) overlapping this time slot.`
    );
  }

  // 5. Prevent overlapping bookings for the same patient
  const patientConflict = await tx.appointment.findFirst({
    where: {
      organizationId,
      patientId,
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
      scheduledStart: { lt: scheduledEnd },
      scheduledEnd: { gt: scheduledStart },
    },
  });

  if (patientConflict) {
    throw new ConflictError(
      `Patient already has an overlapping appointment (${patientConflict.appointmentCode}) during this time slot.`
    );
  }

  return doctorBranch;
}

export async function getAvailableSlots(
  ctx: AuthContext,
  params: {
    doctorId: string;
    branchId: string;
    date: string; // YYYY-MM-DD
    durationMinutes?: number;
    excludeAppointmentId?: string;
  }
) {
  await assertBranchAccess(ctx, params.branchId);

  const [year, month, day] = params.date.split("-").map(Number);
  if (!year || !month || !day) {
    throw new ValidationError("Date must be in YYYY-MM-DD format.");
  }

  const dayStart = new Date(year, month - 1, day, 0, 0, 0, 0);
  const dayEnd = new Date(year, month - 1, day, 23, 59, 59, 999);
  const dayOfWeek = dayStart.getDay();

  const [doctorBranch, schedule, activeLeave, bookings] = await Promise.all([
    prisma.doctorBranch.findUnique({
      where: {
        doctorId_branchId: {
          doctorId: params.doctorId,
          branchId: params.branchId,
        },
      },
      include: { doctor: true, branch: true },
    }),
    prisma.doctorSchedule.findUnique({
      where: {
        doctorId_branchId_dayOfWeek: {
          doctorId: params.doctorId,
          branchId: params.branchId,
          dayOfWeek,
        },
      },
    }),
    prisma.doctorLeave.findFirst({
      where: {
        doctorId: params.doctorId,
        status: "APPROVED",
        OR: [{ branchId: null }, { branchId: params.branchId }],
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
    }),
    prisma.appointment.findMany({
      where: {
        organizationId: ctx.organizationId,
        doctorId: params.doctorId,
        ...(params.excludeAppointmentId
          ? { id: { not: params.excludeAppointmentId } }
          : {}),
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        scheduledStart: { lt: dayEnd },
        scheduledEnd: { gt: dayStart },
      },
      include: {
        patient: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  if (!doctorBranch || !doctorBranch.isActive) {
    throw new NotFoundError("Doctor is not assigned to the selected branch.");
  }

  const slots = generateDayTimeSlots({
    dateStr: params.date,
    schedule: schedule
      ? {
          isWorking: schedule.isWorking,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          breakStartTime: schedule.breakStartTime,
          breakEndTime: schedule.breakEndTime,
          slotDurationMinutes: schedule.slotDurationMinutes,
        }
      : null,
    durationMinutes: params.durationMinutes ?? doctorBranch.slotDurationMinutes,
    occupied: bookings.map((b) => ({
      id: b.id,
      appointmentCode: b.appointmentCode,
      patientName: `${b.patient.firstName} ${b.patient.lastName}`,
      start: b.scheduledStart,
      end: b.scheduledEnd,
    })),
    isOnLeave: Boolean(activeLeave) || doctorBranch.doctor.status !== "ACTIVE",
  });

  return {
    date: params.date,
    branchId: params.branchId,
    doctorId: params.doctorId,
    consultationFee: doctorBranch.consultationFee,
    isWorkingDay: Boolean(schedule?.isWorking),
    isOnLeave: Boolean(activeLeave),
    leaveReason: activeLeave?.reason ?? null,
    schedule: schedule
      ? {
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          breakStartTime: schedule.breakStartTime,
          breakEndTime: schedule.breakEndTime,
          slotDurationMinutes: schedule.slotDurationMinutes,
        }
      : null,
    slots,
  };
}

export async function listAppointments(
  ctx: AuthContext,
  filters: AppointmentListFilters = {}
) {
  const scopedBranchIds = resolveScopedBranchIds(
    ctx,
    filters.branchId && filters.branchId !== "ALL" ? filters.branchId : undefined
  );

  const where: Prisma.AppointmentWhereInput = {
    organizationId: ctx.organizationId,
    ...(scopedBranchIds !== null ? { branchId: { in: scopedBranchIds } } : {}),
  };

  if (filters.doctorId && filters.doctorId !== "ALL") {
    where.doctorId = filters.doctorId;
  }
  if (filters.patientId) {
    where.patientId = filters.patientId;
  }
  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status;
  }
  if (filters.type && filters.type !== "ALL") {
    where.type = filters.type;
  }

  if (filters.from || filters.to) {
    where.scheduledStart = {};
    if (filters.from) where.scheduledStart.gte = new Date(filters.from);
    if (filters.to) where.scheduledStart.lte = new Date(filters.to);
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { appointmentCode: { contains: q, mode: "insensitive" } },
      { reason: { contains: q, mode: "insensitive" } },
      { patient: { firstName: { contains: q, mode: "insensitive" } } },
      { patient: { lastName: { contains: q, mode: "insensitive" } } },
      { patient: { patientCode: { contains: q, mode: "insensitive" } } },
      { doctor: { firstName: { contains: q, mode: "insensitive" } } },
      { doctor: { lastName: { contains: q, mode: "insensitive" } } },
    ];
  }

  const appointments = await prisma.appointment.findMany({
    where,
    include: {
      branch: { select: { id: true, code: true, name: true, city: true } },
      patient: {
        select: {
          id: true,
          patientCode: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      },
      doctor: {
        select: {
          id: true,
          doctorCode: true,
          firstName: true,
          lastName: true,
          specialization: true,
        },
      },
      statusHistory: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          changedBy: {
            select: { firstName: true, lastName: true, employeeCode: true },
          },
        },
      },
    },
    orderBy: { scheduledStart: "asc" },
    take: 300,
  });

  return appointments.map((a) => ({
    ...a,
    patientName: `${a.patient.firstName} ${a.patient.lastName}`,
    doctorName: `Dr. ${a.doctor.firstName} ${a.doctor.lastName}`,
  }));
}

export async function getAppointmentById(
  ctx: AuthContext,
  appointmentId: string
) {
  const apt = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId: ctx.organizationId },
    include: {
      branch: { select: { id: true, code: true, name: true, city: true } },
      patient: {
        select: {
          id: true,
          patientCode: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
        },
      },
      doctor: {
        select: {
          id: true,
          doctorCode: true,
          firstName: true,
          lastName: true,
          specialization: true,
        },
      },
      statusHistory: {
        orderBy: { createdAt: "desc" },
        include: {
          changedBy: {
            select: { firstName: true, lastName: true, employeeCode: true },
          },
        },
      },
    },
  });

  if (!apt) {
    throw new NotFoundError("Appointment not found.");
  }

  await assertBranchAccess(ctx, apt.branchId);
  return {
    ...apt,
    patientName: `${apt.patient.firstName} ${apt.patient.lastName}`,
    doctorName: `Dr. ${apt.doctor.firstName} ${apt.doctor.lastName}`,
  };
}

export async function createAppointment(
  ctx: AuthContext,
  input: CreateAppointmentInput,
  meta: RequestMeta
) {
  await assertBranchAccess(ctx, input.branchId);

  const scheduledStart = new Date(input.scheduledStart);
  if (Number.isNaN(scheduledStart.getTime())) {
    throw new ValidationError("Invalid appointment start time.");
  }

  const appointmentType = await prisma.appointmentType.findUnique({
    where: {
      organizationId_code: {
        organizationId: ctx.organizationId,
        code: input.type,
      },
    },
  });

  const durationMinutes =
    input.durationMinutes ??
    appointmentType?.defaultDurationMinutes ??
    DEFAULT_TYPE_DURATIONS[input.type] ??
    30;

  const scheduledEnd = new Date(
    scheduledStart.getTime() + durationMinutes * 60_000
  );

  return prisma.$transaction(async (tx) => {
    const patient = await tx.patient.findFirst({
      where: { id: input.patientId, organizationId: ctx.organizationId },
    });
    if (!patient) {
      throw new NotFoundError("Selected patient does not exist.");
    }
    if (patient.status !== "ACTIVE") {
      throw new ValidationError(
        "Cannot book an appointment for an inactive patient. Reactivate the patient first."
      );
    }

    const doctorBranch = await validateDoctorScheduleAndConflicts(tx, {
      organizationId: ctx.organizationId,
      doctorId: input.doctorId,
      branchId: input.branchId,
      patientId: input.patientId,
      scheduledStart,
      scheduledEnd,
      isWalkIn: input.isWalkIn,
    });

    const appointmentCode = await nextSequenceCode(
      ctx.organizationId,
      "APPOINTMENT",
      "APT",
      6,
      tx
    );

    const initialStatus: AppointmentStatus = input.isWalkIn
      ? "CHECKED_IN"
      : "SCHEDULED";

    const created = await tx.appointment.create({
      data: {
        organizationId: ctx.organizationId,
        appointmentCode,
        branchId: input.branchId,
        patientId: input.patientId,
        doctorId: input.doctorId,
        appointmentTypeId: appointmentType?.id ?? null,
        type: input.type,
        status: initialStatus,
        isWalkIn: input.isWalkIn,
        scheduledStart,
        scheduledEnd,
        durationMinutes,
        reason: input.reason || null,
        notes: input.notes || null,
        checkedInAt: input.isWalkIn ? new Date() : null,
        createdById: ctx.userId,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        patient: {
          select: {
            id: true,
            patientCode: true,
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
        doctor: {
          select: {
            id: true,
            doctorCode: true,
            firstName: true,
            lastName: true,
            specialization: true,
          },
        },
      },
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId: created.id,
        fromStatus: null,
        toStatus: initialStatus,
        reason: input.isWalkIn
          ? "Walk-in appointment registered"
          : "Appointment scheduled",
        changedById: ctx.userId,
      },
    });

    // Automatically link centralized patient to this branch without duplicating profile
    await tx.patientBranchAccess.upsert({
      where: {
        patientId_branchId: {
          patientId: input.patientId,
          branchId: input.branchId,
        },
      },
      update: { lastVisitAt: new Date() },
      create: {
        patientId: input.patientId,
        branchId: input.branchId,
        isHomeBranch: patient.registeredBranchId === input.branchId,
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        actorUserId: ctx.userId,
        action: input.isWalkIn
          ? "WALKIN_APPOINTMENT_CREATED"
          : "APPOINTMENT_CREATED",
        entityType: "Appointment",
        entityId: created.id,
        summary: `Booked ${appointmentCode} for ${patient.firstName} ${patient.lastName} with Dr. ${doctorBranch.doctor.firstName} ${doctorBranch.doctor.lastName} at ${doctorBranch.branch.name}`,
        newValues: {
          appointmentCode,
          patientId: patient.id,
          doctorId: input.doctorId,
          branchId: input.branchId,
          scheduledStart: scheduledStart.toISOString(),
          scheduledEnd: scheduledEnd.toISOString(),
          type: input.type,
          isWalkIn: input.isWalkIn,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return created;
  });
}

export async function rescheduleAppointment(
  ctx: AuthContext,
  appointmentId: string,
  input: RescheduleAppointmentInput,
  meta: RequestMeta
) {
  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId: ctx.organizationId },
    include: { patient: true, doctor: true },
  });
  if (!existing) {
    throw new NotFoundError("Appointment not found.");
  }

  await assertBranchAccess(ctx, existing.branchId);

  if (isTerminalAppointmentStatus(existing.status)) {
    throw new ValidationError(
      `Cannot reschedule an appointment in "${existing.status}" status.`
    );
  }

  const newStart = new Date(input.scheduledStart);
  const newDuration = input.durationMinutes ?? existing.durationMinutes;
  const newEnd = new Date(newStart.getTime() + newDuration * 60_000);
  const targetDoctorId = input.doctorId ?? existing.doctorId;

  return prisma.$transaction(async (tx) => {
    await validateDoctorScheduleAndConflicts(tx, {
      organizationId: ctx.organizationId,
      doctorId: targetDoctorId,
      branchId: existing.branchId,
      patientId: existing.patientId,
      scheduledStart: newStart,
      scheduledEnd: newEnd,
      isWalkIn: false,
      excludeAppointmentId: existing.id,
    });

    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        doctorId: targetDoctorId,
        scheduledStart: newStart,
        scheduledEnd: newEnd,
        durationMinutes: newDuration,
        status: existing.status === "CONFIRMED" ? "SCHEDULED" : existing.status,
      },
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId,
        fromStatus: existing.status,
        toStatus: updated.status,
        reason: input.reason
          ? `Rescheduled: ${input.reason}`
          : "Appointment rescheduled to new time slot",
        changedById: ctx.userId,
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: existing.branchId,
        actorUserId: ctx.userId,
        action: "APPOINTMENT_RESCHEDULED",
        entityType: "Appointment",
        entityId: appointmentId,
        summary: `Rescheduled ${existing.appointmentCode} for ${existing.patient.firstName} ${existing.patient.lastName}`,
        previousValues: {
          scheduledStart: existing.scheduledStart.toISOString(),
          scheduledEnd: existing.scheduledEnd.toISOString(),
          doctorId: existing.doctorId,
        },
        newValues: {
          scheduledStart: newStart.toISOString(),
          scheduledEnd: newEnd.toISOString(),
          doctorId: targetDoctorId,
          reason: input.reason || null,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function transitionAppointmentStatus(
  ctx: AuthContext,
  appointmentId: string,
  input: UpdateAppointmentStatusInput,
  meta: RequestMeta
) {
  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId: ctx.organizationId },
    include: { patient: true },
  });
  if (!existing) {
    throw new NotFoundError("Appointment not found.");
  }

  await assertBranchAccess(ctx, existing.branchId);
  validateStatusTransition(
    existing.status,
    input.status,
    input.cancellationReason
  );

  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: input.status,
        ...(input.status === "CHECKED_IN" ? { checkedInAt: now } : {}),
        ...(input.status === "COMPLETED" ? { completedAt: now } : {}),
        ...(input.status === "CANCELLED"
          ? {
              cancelledAt: now,
              cancelledById: ctx.userId,
              cancellationReason: input.cancellationReason?.trim() || null,
            }
          : {}),
      },
    });

    await tx.appointmentStatusHistory.create({
      data: {
        appointmentId,
        fromStatus: existing.status,
        toStatus: input.status,
        reason:
          input.status === "CANCELLED"
            ? input.cancellationReason
            : input.reason || null,
        changedById: ctx.userId,
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: existing.branchId,
        actorUserId: ctx.userId,
        action:
          input.status === "CANCELLED"
            ? "APPOINTMENT_CANCELLED"
            : "APPOINTMENT_STATUS_CHANGED",
        entityType: "Appointment",
        entityId: appointmentId,
        summary: `Changed ${existing.appointmentCode} (${existing.patient.firstName} ${existing.patient.lastName}) from ${existing.status} to ${input.status}`,
        previousValues: { status: existing.status },
        newValues: {
          status: input.status,
          cancellationReason:
            input.status === "CANCELLED" ? input.cancellationReason : undefined,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function updateAppointmentNotes(
  ctx: AuthContext,
  appointmentId: string,
  input: UpdateAppointmentNotesInput,
  meta: RequestMeta
) {
  const existing = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId: ctx.organizationId },
  });
  if (!existing) {
    throw new NotFoundError("Appointment not found.");
  }
  await assertBranchAccess(ctx, existing.branchId);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        ...(input.reason !== undefined ? { reason: input.reason || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: existing.branchId,
        actorUserId: ctx.userId,
        action: "APPOINTMENT_UPDATED",
        entityType: "Appointment",
        entityId: appointmentId,
        summary: `Updated notes/details on appointment ${existing.appointmentCode}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

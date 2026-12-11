import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nextSequenceCode, recordAuditLog, type RequestMeta } from "@/lib/audit";
import {
  assertBranchAccess,
  canAccessBranch,
  resolveScopedBranchIds,
  type AuthContext,
} from "@/lib/permissions-core";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import type {
  CreateDoctorInput,
  CreateDoctorLeaveInput,
  UpdateDoctorInput,
  UpsertSchedulesInput,
} from "./schemas";

export interface DoctorListFilters {
  search?: string;
  branchId?: string;
  specialization?: string;
  status?: "ALL" | "ACTIVE" | "INACTIVE" | "ON_LEAVE";
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export async function listDoctors(
  ctx: AuthContext,
  filters: DoctorListFilters = {}
) {
  const scopedBranchIds = resolveScopedBranchIds(
    ctx,
    filters.branchId && filters.branchId !== "ALL" ? filters.branchId : undefined
  );

  const where: Prisma.DoctorWhereInput = {
    organizationId: ctx.organizationId,
  };

  if (scopedBranchIds !== null) {
    where.doctorBranches = {
      some: {
        branchId: { in: scopedBranchIds },
        isActive: true,
      },
    };
  }

  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status;
  }

  if (filters.specialization && filters.specialization !== "ALL") {
    where.specialization = { equals: filters.specialization, mode: "insensitive" };
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { doctorCode: { contains: q, mode: "insensitive" } },
      { specialization: { contains: q, mode: "insensitive" } },
      { qualifications: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const doctors = await prisma.doctor.findMany({
    where,
    include: {
      doctorBranches: {
        where: { isActive: true },
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      },
      schedules: {
        where: { isWorking: true },
        select: { branchId: true, dayOfWeek: true, startTime: true, endTime: true },
      },
      leaves: {
        where: { status: "APPROVED", endDate: { gte: new Date() } },
        orderBy: { startDate: "asc" },
        take: 3,
      },
      _count: {
        select: {
          appointments: {
            where: {
              scheduledStart: { gte: new Date() },
              status: { notIn: ["CANCELLED", "NO_SHOW"] },
            },
          },
        },
      },
    },
    orderBy: [{ status: "asc" }, { firstName: "asc" }],
  });

  return doctors.map((d) => ({
    id: d.id,
    doctorCode: d.doctorCode,
    firstName: d.firstName,
    lastName: d.lastName,
    fullName: `Dr. ${d.firstName} ${d.lastName}`,
    email: d.email,
    phone: d.phone,
    qualifications: d.qualifications,
    specialization: d.specialization,
    licenseNumber: d.licenseNumber,
    experienceYears: d.experienceYears,
    defaultConsultationFee: d.defaultConsultationFee,
    bio: d.bio,
    status: d.status,
    branches: d.doctorBranches.map((db) => ({
      id: db.branch.id,
      code: db.branch.code,
      name: db.branch.name,
      city: db.branch.city,
      consultationFee: db.consultationFee,
      slotDurationMinutes: db.slotDurationMinutes,
      isPrimary: db.isPrimary,
    })),
    workingDaysCount: d.schedules.length,
    upcomingLeaves: d.leaves,
    upcomingAppointmentsCount: d._count.appointments,
  }));
}

export async function getDoctorById(ctx: AuthContext, doctorId: string) {
  const doctor = await prisma.doctor.findFirst({
    where: { id: doctorId, organizationId: ctx.organizationId },
    include: {
      doctorBranches: {
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      },
      schedules: {
        orderBy: [{ branchId: "asc" }, { dayOfWeek: "asc" }],
      },
      leaves: {
        include: {
          branch: { select: { id: true, code: true, name: true } },
        },
        orderBy: { startDate: "desc" },
        take: 25,
      },
      appointments: {
        where: {
          scheduledStart: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          },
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
        },
        orderBy: { scheduledStart: "asc" },
        take: 30,
      },
    },
  });

  if (!doctor) {
    throw new NotFoundError("Doctor profile not found.");
  }

  if (!ctx.allBranchesAccess && !ctx.isSuperAdmin) {
    const authorized = doctor.doctorBranches.some(
      (db) => db.isActive && canAccessBranch(ctx, db.branchId)
    );
    if (!authorized) {
      throw new ForbiddenError(
        "You cannot view doctor profiles outside your authorized branches."
      );
    }
  }

  return {
    ...doctor,
    fullName: `Dr. ${doctor.firstName} ${doctor.lastName}`,
    // Filter appointments to only branches the viewer can access
    appointments: doctor.appointments.filter((a) =>
      canAccessBranch(ctx, a.branchId)
    ),
  };
}

export async function createDoctor(
  ctx: AuthContext,
  input: CreateDoctorInput,
  meta: RequestMeta
) {
  const normalizedEmail = input.email.toLowerCase();
  const existing = await prisma.doctor.findUnique({
    where: {
      organizationId_email: {
        organizationId: ctx.organizationId,
        email: normalizedEmail,
      },
    },
  });
  if (existing) {
    throw new ConflictError(`A doctor with email "${normalizedEmail}" already exists.`);
  }

  for (const b of input.branches) {
    await assertBranchAccess(ctx, b.branchId);
  }

  const branchIds = Array.from(new Set(input.branches.map((b) => b.branchId)));
  const validBranches = await prisma.branch.findMany({
    where: { id: { in: branchIds }, organizationId: ctx.organizationId },
  });
  if (validBranches.length !== branchIds.length) {
    throw new ValidationError("One or more selected branches do not exist.");
  }

  return prisma.$transaction(async (tx) => {
    const doctorCode = await nextSequenceCode(
      ctx.organizationId,
      "DOCTOR",
      "DOC",
      4,
      tx
    );

    const created = await tx.doctor.create({
      data: {
        organizationId: ctx.organizationId,
        doctorCode,
        firstName: input.firstName,
        lastName: input.lastName,
        email: normalizedEmail,
        phone: input.phone,
        qualifications: input.qualifications,
        specialization: input.specialization,
        licenseNumber: input.licenseNumber || null,
        experienceYears: input.experienceYears ?? null,
        defaultConsultationFee: input.defaultConsultationFee,
        bio: input.bio || null,
        status: input.status,
      },
    });

    const hasPrimary = input.branches.some((b) => b.isPrimary);
    for (let i = 0; i < input.branches.length; i++) {
      const b = input.branches[i];
      await tx.doctorBranch.create({
        data: {
          doctorId: created.id,
          branchId: b.branchId,
          consultationFee: b.consultationFee,
          slotDurationMinutes: b.slotDurationMinutes,
          isPrimary: hasPrimary ? b.isPrimary : i === 0,
          isActive: b.isActive,
        },
      });

      // Provision sensible Mon-Sat default schedule for each assigned branch
      await tx.doctorSchedule.createMany({
        data: [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          doctorId: created.id,
          branchId: b.branchId,
          dayOfWeek,
          isWorking: true,
          startTime: "09:00",
          endTime: "17:00",
          breakStartTime: "13:00",
          breakEndTime: "14:00",
          slotDurationMinutes: b.slotDurationMinutes,
        })),
      });
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: input.branches[0].branchId,
        actorUserId: ctx.userId,
        action: "DOCTOR_CREATED",
        entityType: "Doctor",
        entityId: created.id,
        summary: `Registered Dr. ${created.firstName} ${created.lastName} (${doctorCode}) — ${created.specialization}`,
        newValues: {
          doctorCode,
          email: normalizedEmail,
          specialization: created.specialization,
          branches: input.branches.map((b) => ({
            branchId: b.branchId,
            fee: b.consultationFee,
          })),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return created;
  });
}

export async function updateDoctor(
  ctx: AuthContext,
  doctorId: string,
  input: UpdateDoctorInput,
  meta: RequestMeta
) {
  const existing = await prisma.doctor.findFirst({
    where: { id: doctorId, organizationId: ctx.organizationId },
    include: { doctorBranches: true },
  });
  if (!existing) {
    throw new NotFoundError("Doctor profile not found.");
  }

  if (!ctx.allBranchesAccess && !ctx.isSuperAdmin) {
    const allowed = existing.doctorBranches.some((db) =>
      canAccessBranch(ctx, db.branchId)
    );
    if (!allowed) {
      throw new ForbiddenError(
        "You cannot edit doctors outside your authorized branches."
      );
    }
  }

  if (input.branches) {
    for (const b of input.branches) {
      await assertBranchAccess(ctx, b.branchId);
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.doctor.update({
      where: { id: doctorId },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.email !== undefined ? { email: input.email.toLowerCase() } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.qualifications !== undefined
          ? { qualifications: input.qualifications }
          : {}),
        ...(input.specialization !== undefined
          ? { specialization: input.specialization }
          : {}),
        ...(input.licenseNumber !== undefined
          ? { licenseNumber: input.licenseNumber || null }
          : {}),
        ...(input.experienceYears !== undefined
          ? { experienceYears: input.experienceYears }
          : {}),
        ...(input.defaultConsultationFee !== undefined
          ? { defaultConsultationFee: input.defaultConsultationFee }
          : {}),
        ...(input.bio !== undefined ? { bio: input.bio || null } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });

    if (input.branches) {
      const nextBranchIds = input.branches.map((b) => b.branchId);
      // Only remove branch assignments the actor is authorized to manage
      const removableBranchIds = existing.doctorBranches
        .map((db) => db.branchId)
        .filter(
          (bId) => !nextBranchIds.includes(bId) && canAccessBranch(ctx, bId)
        );

      if (removableBranchIds.length > 0) {
        await tx.doctorBranch.deleteMany({
          where: { doctorId, branchId: { in: removableBranchIds } },
        });
      }

      for (const b of input.branches) {
        await tx.doctorBranch.upsert({
          where: { doctorId_branchId: { doctorId, branchId: b.branchId } },
          update: {
            consultationFee: b.consultationFee,
            slotDurationMinutes: b.slotDurationMinutes,
            isPrimary: b.isPrimary,
            isActive: b.isActive,
          },
          create: {
            doctorId,
            branchId: b.branchId,
            consultationFee: b.consultationFee,
            slotDurationMinutes: b.slotDurationMinutes,
            isPrimary: b.isPrimary,
            isActive: b.isActive,
          },
        });
      }
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: ctx.activeBranchId ?? existing.doctorBranches[0]?.branchId ?? null,
        actorUserId: ctx.userId,
        action: "DOCTOR_UPDATED",
        entityType: "Doctor",
        entityId: doctorId,
        summary: `Updated profile for Dr. ${updated.firstName} ${updated.lastName} (${updated.doctorCode})`,
        previousValues: {
          specialization: existing.specialization,
          status: existing.status,
          defaultConsultationFee: existing.defaultConsultationFee,
        },
        newValues: {
          specialization: updated.specialization,
          status: updated.status,
          defaultConsultationFee: updated.defaultConsultationFee,
          branchesUpdated: Boolean(input.branches),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function saveDoctorBranchSchedules(
  ctx: AuthContext,
  doctorId: string,
  input: UpsertSchedulesInput,
  meta: RequestMeta
) {
  await assertBranchAccess(ctx, input.branchId);

  const assignment = await prisma.doctorBranch.findUnique({
    where: {
      doctorId_branchId: { doctorId, branchId: input.branchId },
    },
    include: { doctor: true, branch: true },
  });

  if (!assignment || assignment.doctor.organizationId !== ctx.organizationId) {
    throw new NotFoundError(
      "Doctor is not assigned to the selected branch."
    );
  }

  // Validate time ranges
  for (const day of input.days) {
    if (!day.isWorking) continue;
    const start = toMinutes(day.startTime);
    const end = toMinutes(day.endTime);
    if (start >= end) {
      throw new ValidationError(
        `Working end time must be after start time for day ${day.dayOfWeek}.`
      );
    }
    if (day.breakStartTime && day.breakEndTime) {
      const bStart = toMinutes(day.breakStartTime);
      const bEnd = toMinutes(day.breakEndTime);
      if (bStart >= bEnd || bStart < start || bEnd > end) {
        throw new ValidationError(
          `Break window must fall strictly inside working hours for day ${day.dayOfWeek}.`
        );
      }
    }
  }

  return prisma.$transaction(async (tx) => {
    for (const day of input.days) {
      await tx.doctorSchedule.upsert({
        where: {
          doctorId_branchId_dayOfWeek: {
            doctorId,
            branchId: input.branchId,
            dayOfWeek: day.dayOfWeek,
          },
        },
        update: {
          isWorking: day.isWorking,
          startTime: day.startTime,
          endTime: day.endTime,
          breakStartTime: day.breakStartTime || null,
          breakEndTime: day.breakEndTime || null,
          slotDurationMinutes: day.slotDurationMinutes,
        },
        create: {
          doctorId,
          branchId: input.branchId,
          dayOfWeek: day.dayOfWeek,
          isWorking: day.isWorking,
          startTime: day.startTime,
          endTime: day.endTime,
          breakStartTime: day.breakStartTime || null,
          breakEndTime: day.breakEndTime || null,
          slotDurationMinutes: day.slotDurationMinutes,
        },
      });
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        actorUserId: ctx.userId,
        action: "DOCTOR_SCHEDULE_UPDATED",
        entityType: "DoctorSchedule",
        entityId: doctorId,
        summary: `Updated weekly schedule for Dr. ${assignment.doctor.firstName} ${assignment.doctor.lastName} at ${assignment.branch.name}`,
        newValues: {
          branchCode: assignment.branch.code,
          workingDays: input.days.filter((d) => d.isWorking).map((d) => d.dayOfWeek),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return tx.doctorSchedule.findMany({
      where: { doctorId, branchId: input.branchId },
      orderBy: { dayOfWeek: "asc" },
    });
  });
}

export async function createDoctorLeave(
  ctx: AuthContext,
  doctorId: string,
  input: CreateDoctorLeaveInput,
  meta: RequestMeta
) {
  const doctor = await prisma.doctor.findFirst({
    where: { id: doctorId, organizationId: ctx.organizationId },
    include: { doctorBranches: { where: { isActive: true } } },
  });
  if (!doctor) {
    throw new NotFoundError("Doctor profile not found.");
  }

  if (input.branchId) {
    await assertBranchAccess(ctx, input.branchId);
  } else if (!ctx.allBranchesAccess && !ctx.isSuperAdmin) {
    // Non-all-branch admin must scope leave to an authorized branch or manage a doctor strictly in their branches
    const allOwned = doctor.doctorBranches.every((db) =>
      canAccessBranch(ctx, db.branchId)
    );
    if (!allOwned) {
      throw new ForbiddenError(
        "Select your specific authorized branch when scheduling leave for a multi-branch doctor."
      );
    }
  }

  const startDate = new Date(input.startDate);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(input.endDate);
  endDate.setHours(23, 59, 59, 999);

  return prisma.$transaction(async (tx) => {
    const leave = await tx.doctorLeave.create({
      data: {
        organizationId: ctx.organizationId,
        doctorId,
        branchId: input.branchId || null,
        startDate,
        endDate,
        leaveType: input.leaveType,
        status: "APPROVED",
        reason: input.reason || null,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
      },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: input.branchId ?? ctx.activeBranchId,
        actorUserId: ctx.userId,
        action: "DOCTOR_LEAVE_CREATED",
        entityType: "DoctorLeave",
        entityId: leave.id,
        summary: `Scheduled ${input.leaveType} leave for Dr. ${doctor.firstName} ${doctor.lastName} (${input.startDate} to ${input.endDate})`,
        newValues: {
          doctorId,
          branchId: input.branchId ?? null,
          startDate: input.startDate,
          endDate: input.endDate,
          leaveType: input.leaveType,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return leave;
  });
}

export async function cancelDoctorLeave(
  ctx: AuthContext,
  doctorId: string,
  leaveId: string,
  meta: RequestMeta
) {
  const leave = await prisma.doctorLeave.findFirst({
    where: { id: leaveId, doctorId, organizationId: ctx.organizationId },
    include: { doctor: true },
  });
  if (!leave) {
    throw new NotFoundError("Leave record not found.");
  }
  if (leave.branchId) {
    await assertBranchAccess(ctx, leave.branchId);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.doctorLeave.update({
      where: { id: leaveId },
      data: { status: "CANCELLED" },
    });

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: leave.branchId ?? ctx.activeBranchId,
        actorUserId: ctx.userId,
        action: "DOCTOR_LEAVE_CANCELLED",
        entityType: "DoctorLeave",
        entityId: leaveId,
        summary: `Cancelled leave for Dr. ${leave.doctor.firstName} ${leave.doctor.lastName}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

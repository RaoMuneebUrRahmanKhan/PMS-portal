import { z } from "zod";

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const doctorBranchAssignmentSchema = z.object({
  branchId: z.string().min(1),
  consultationFee: z.coerce.number().int().min(0, "Fee cannot be negative").max(500000),
  slotDurationMinutes: z.coerce.number().int().min(10).max(120).default(30),
  isPrimary: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const createDoctorSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().email("Valid email is required").max(120),
  phone: z.string().trim().min(7, "Valid phone number is required").max(30),
  qualifications: z.string().trim().min(2, "Qualifications are required").max(200),
  specialization: z.string().trim().min(2, "Specialization is required").max(120),
  licenseNumber: z.string().trim().max(60).optional().or(z.literal("")),
  experienceYears: z.coerce.number().int().min(0).max(70).optional(),
  defaultConsultationFee: z.coerce.number().int().min(0).max(500000).default(2500),
  bio: z.string().trim().max(1500).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE", "ON_LEAVE"]).default("ACTIVE"),
  branches: z
    .array(doctorBranchAssignmentSchema)
    .min(1, "Assign the doctor to at least one branch"),
});

export const updateDoctorSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  email: z.string().trim().email().max(120).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  qualifications: z.string().trim().min(2).max(200).optional(),
  specialization: z.string().trim().min(2).max(120).optional(),
  licenseNumber: z.string().trim().max(60).optional().or(z.literal("")),
  experienceYears: z.coerce.number().int().min(0).max(70).nullable().optional(),
  defaultConsultationFee: z.coerce.number().int().min(0).max(500000).optional(),
  bio: z.string().trim().max(1500).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE", "ON_LEAVE"]).optional(),
  branches: z.array(doctorBranchAssignmentSchema).min(1).optional(),
});

export const scheduleDaySchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  isWorking: z.boolean(),
  startTime: z.string().regex(hhmmRegex, "Use HH:MM format (e.g. 09:00)"),
  endTime: z.string().regex(hhmmRegex, "Use HH:MM format (e.g. 17:00)"),
  breakStartTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakEndTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  slotDurationMinutes: z.coerce.number().int().min(10).max(120).default(30),
});

export const upsertSchedulesSchema = z.object({
  branchId: z.string().min(1, "Branch is required"),
  days: z.array(scheduleDaySchema).min(1).max(7),
});

export const createDoctorLeaveSchema = z
  .object({
    branchId: z.string().nullable().optional(),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    leaveType: z.enum(["ANNUAL", "SICK", "CONFERENCE", "EMERGENCY", "OTHER"]).default("ANNUAL"),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .refine((d) => new Date(d.startDate) <= new Date(d.endDate), {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type UpsertSchedulesInput = z.infer<typeof upsertSchedulesSchema>;
export type CreateDoctorLeaveInput = z.infer<typeof createDoctorLeaveSchema>;

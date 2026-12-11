import { z } from "zod";

export const appointmentTypeCodeSchema = z.enum([
  "INITIAL_CONSULTATION",
  "FOLLOW_UP",
  "DENTAL_EXAMINATION",
  "CLEANING",
  "ROOT_CANAL",
  "EXTRACTION",
  "OTHER_PROCEDURE",
]);

export const appointmentStatusSchema = z.enum([
  "SCHEDULED",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_CONSULTATION",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
]);

export const createAppointmentSchema = z.object({
  branchId: z.string().min(1, "Branch is required"),
  patientId: z.string().min(1, "Patient is required"),
  doctorId: z.string().min(1, "Doctor is required"),
  type: appointmentTypeCodeSchema.default("INITIAL_CONSULTATION"),
  scheduledStart: z
    .string()
    .min(1, "Appointment date and time are required")
    .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid appointment date/time"),
  durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
  isWalkIn: z.boolean().default(false),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
});

export const rescheduleAppointmentSchema = z.object({
  scheduledStart: z
    .string()
    .min(1, "New start time is required")
    .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date/time"),
  durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
  doctorId: z.string().min(1).optional(),
  reason: z.string().trim().max(400).optional().or(z.literal("")),
});

export const updateAppointmentStatusSchema = z.object({
  status: appointmentStatusSchema,
  cancellationReason: z.string().trim().max(500).optional().or(z.literal("")),
  reason: z.string().trim().max(400).optional().or(z.literal("")),
});

export const updateAppointmentNotesSchema = z.object({
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
  type: appointmentTypeCodeSchema.optional(),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;
export type UpdateAppointmentStatusInput = z.infer<typeof updateAppointmentStatusSchema>;
export type UpdateAppointmentNotesInput = z.infer<typeof updateAppointmentNotesSchema>;

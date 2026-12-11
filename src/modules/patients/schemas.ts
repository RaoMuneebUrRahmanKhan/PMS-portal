import { z } from "zod";

export const medicalHistorySchema = z.object({
  allergies: z.array(z.string().trim().min(1)).default([]),
  chronicConditions: z.array(z.string().trim().min(1)).default([]),
  currentMedications: z.array(z.string().trim().min(1)).default([]),
  surgicalHistory: z.string().trim().max(1000).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const dentalHistorySchema = z.object({
  previousTreatments: z.string().trim().max(1000).optional().or(z.literal("")),
  chiefComplaints: z.string().trim().max(1000).optional().or(z.literal("")),
  oralHygieneNotes: z.string().trim().max(1000).optional().or(z.literal("")),
  lastDentalVisit: z.string().trim().max(40).optional().or(z.literal("")),
  smokingStatus: z.string().trim().max(60).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const emergencyContactSchema = z.object({
  name: z.string().trim().min(2, "Contact name is required").max(100),
  relationship: z.string().trim().min(2, "Relationship is required").max(60),
  phone: z.string().trim().min(7, "Contact phone is required").max(30),
  email: z.string().trim().email().optional().or(z.literal("")),
  isEmergency: z.boolean().default(true),
  isPrimary: z.boolean().default(true),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export const createPatientSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required")
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date of birth")
    .refine((val) => new Date(val) <= new Date(), "Date of birth cannot be in the future"),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]),
  phone: z
    .string()
    .trim()
    .min(7, "Valid phone number is required")
    .max(30),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(250).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  bloodGroup: z.string().trim().max(10).optional().or(z.literal("")),
  registeredBranchId: z.string().min(1, "Registration branch is required"),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
  emergencyContact: emergencyContactSchema.optional(),
  medicalHistory: medicalHistorySchema.optional(),
  dentalHistory: dentalHistorySchema.optional(),
  allowPossibleDuplicate: z.boolean().default(false),
});

export const updatePatientSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  dateOfBirth: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date of birth")
    .refine((val) => new Date(val) <= new Date(), "Date of birth cannot be in the future")
    .optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().max(250).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  bloodGroup: z.string().trim().max(10).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
  emergencyContact: emergencyContactSchema.optional(),
  medicalHistory: medicalHistorySchema.optional(),
  dentalHistory: dentalHistorySchema.optional(),
});

export const checkDuplicatesSchema = z.object({
  firstName: z.string().trim().optional().default(""),
  lastName: z.string().trim().optional().default(""),
  dateOfBirth: z.string().optional(),
  phone: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  excludePatientId: z.string().optional(),
  rules: z
    .object({
      matchByPhone: z.boolean().default(true),
      matchByNameAndDob: z.boolean().default(true),
      matchByEmail: z.boolean().default(true),
      matchByNameAndPartialPhone: z.boolean().default(true),
    })
    .optional(),
});

export const documentCategorySchema = z.enum([
  "XRAY",
  "LAB_REPORT",
  "CONSENT_FORM",
  "PRESCRIPTION",
  "ID_PROOF",
  "CLINICAL_PHOTO",
  "OTHER",
]);

export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type CheckDuplicatesInput = z.infer<typeof checkDuplicatesSchema>;
export type MedicalHistoryData = z.infer<typeof medicalHistorySchema>;
export type DentalHistoryData = z.infer<typeof dentalHistorySchema>;

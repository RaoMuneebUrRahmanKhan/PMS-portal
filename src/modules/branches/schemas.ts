import { z } from "zod";

export const operatingHoursSchema = z
  .object({
    monday: z.string().max(40).default("09:00 - 21:00"),
    tuesday: z.string().max(40).default("09:00 - 21:00"),
    wednesday: z.string().max(40).default("09:00 - 21:00"),
    thursday: z.string().max(40).default("09:00 - 21:00"),
    friday: z.string().max(40).default("09:00 - 21:00"),
    saturday: z.string().max(40).default("10:00 - 20:00"),
    sunday: z.string().max(40).default("Closed"),
  })
  .optional();

export const createBranchSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Branch code must be at least 2 characters")
    .max(20, "Branch code must be at most 20 characters")
    .regex(
      /^[A-Z0-9-]+$/,
      "Branch code must use uppercase letters, numbers, and hyphens (e.g. DV-KHI-01)"
    ),
  name: z.string().trim().min(2, "Branch name is required").max(120),
  type: z.enum(["MAIN", "CLINIC", "SATELLITE"]).default("CLINIC"),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z
    .string()
    .trim()
    .email("Enter a valid branch email")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().min(4, "Address is required").max(250),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().max(80).optional().or(z.literal("")),
  postalCode: z.string().trim().max(20).optional().or(z.literal("")),
  country: z.string().trim().min(2).max(80).default("Pakistan"),
  timezone: z.string().trim().min(2).max(60).default("Asia/Karachi"),
  isHeadquarters: z.boolean().default(false),
  isActive: z.boolean().default(true),
  operatingHours: operatingHoursSchema,
});

export const updateBranchSchema = createBranchSchema.partial().extend({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9-]+$/, "Use uppercase letters, numbers, and hyphens")
    .optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

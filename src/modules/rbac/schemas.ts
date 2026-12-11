import { z } from "zod";

export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Role code is required")
    .max(40)
    .regex(/^[A-Z0-9_]+$/, "Use uppercase letters, numbers, and underscores (e.g. SENIOR_RECEPTIONIST)"),
  name: z.string().trim().min(2, "Role name is required").max(80),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  scope: z.enum(["ORGANIZATION", "BRANCH"]).default("BRANCH"),
  permissionCodes: z.array(z.string()).default(["dashboard:view"]),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  permissionCodes: z.array(z.string()).optional(),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

import { z } from "zod";
import { passwordPolicySchema } from "@/lib/password";

export const createUserSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().min(1, "Last name is required").max(60),
  email: z.string().trim().email("Enter a valid email address").max(120),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
  password: passwordPolicySchema,
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).default("ACTIVE"),
  allBranchesAccess: z.boolean().default(false),
  roleId: z.string().min(1, "Role is required"),
  branchIds: z
    .array(z.string().min(1))
    .min(1, "Assign at least one branch"),
  primaryBranchId: z.string().min(1, "Primary branch is required"),
});

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
  allBranchesAccess: z.boolean().optional(),
  roleId: z.string().min(1).optional(),
  branchIds: z.array(z.string().min(1)).min(1).optional(),
  primaryBranchId: z.string().min(1).optional(),
  resetPassword: passwordPolicySchema.optional().or(z.literal("")),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

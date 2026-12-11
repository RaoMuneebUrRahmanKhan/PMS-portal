import { z } from "zod";
import { passwordPolicySchema } from "@/lib/password";

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required").max(120),
  currency: z.string().trim().min(3).max(10),
  timezone: z.string().trim().min(2).max(60),
  toothNumberingSystem: z.enum(["FDI", "UNIVERSAL"]),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  website: z.string().trim().max(120).optional().or(z.literal("")),
  address: z.string().trim().max(250).optional().or(z.literal("")),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
    revokeOtherSessions: z.boolean().default(true),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "New password and confirmation do not match",
    path: ["confirmPassword"],
  });

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

import { describe, expect, it } from "vitest";
import { createBranchSchema } from "@/modules/branches/schemas";
import { createUserSchema } from "@/modules/users/schemas";
import { createRoleSchema } from "@/modules/rbac/schemas";
import { changePasswordSchema } from "@/modules/settings/schemas";

describe("Zod Validation Schemas", () => {
  it("validates valid branch creation payload and rejects lowercase codes", () => {
    const ok = createBranchSchema.safeParse({
      code: "DV-KHI-01",
      name: "Clifton Clinic",
      type: "CLINIC",
      address: "Plot 12, Clifton Block 4",
      city: "Karachi",
    });
    expect(ok.success).toBe(true);

    const bad = createBranchSchema.safeParse({
      code: "dv khi 01",
      name: "Clifton Clinic",
      address: "Plot 12",
      city: "Karachi",
    });
    expect(bad.success).toBe(false);
  });

  it("enforces strong password policy on staff creation", () => {
    const weak = createUserSchema.safeParse({
      firstName: "Ali",
      lastName: "Khan",
      email: "ali@davincidental.pk",
      password: "weak",
      roleId: "role_1",
      branchIds: ["br_1"],
      primaryBranchId: "br_1",
    });
    expect(weak.success).toBe(false);

    const strong = createUserSchema.safeParse({
      firstName: "Ali",
      lastName: "Khan",
      email: "ali@davincidental.pk",
      password: "StrongPassword1",
      roleId: "role_1",
      branchIds: ["br_1"],
      primaryBranchId: "br_1",
    });
    expect(strong.success).toBe(true);
  });

  it("validates role code format", () => {
    expect(
      createRoleSchema.safeParse({
        code: "SENIOR_RECEPTIONIST",
        name: "Senior Receptionist",
      }).success
    ).toBe(true);

    expect(
      createRoleSchema.safeParse({
        code: "senior-receptionist",
        name: "Senior Receptionist",
      }).success
    ).toBe(false);
  });

  it("rejects mismatched password confirmation", () => {
    const res = changePasswordSchema.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "NewPassword1",
      confirmPassword: "DifferentPassword1",
    });
    expect(res.success).toBe(false);
  });
});

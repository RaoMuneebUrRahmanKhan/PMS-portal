import { describe, expect, it } from "vitest";
import {
  canAccessBranch,
  computeEffectivePermissions,
  hasPermission,
  resolveScopedBranchIds,
} from "@/lib/permissions-core";
import { ForbiddenError } from "@/lib/errors";

const branchA = {
  id: "br_a",
  code: "DV-LHR-01",
  name: "Gulberg HQ",
  city: "Lahore",
  isHeadquarters: true,
  isActive: true,
};

const branchB = {
  id: "br_b",
  code: "DV-LHR-02",
  name: "DHA Phase 6",
  city: "Lahore",
  isHeadquarters: false,
  isActive: true,
};

const superAdminCtx = {
  allBranchesAccess: true,
  isSuperAdmin: true,
  authorizedBranches: [branchA, branchB],
  activeBranchId: null,
  globalPermissions: ["dashboard:view", "branches:manage", "users:manage"],
  branchPermissions: {},
};

const branchADentistCtx = {
  allBranchesAccess: false,
  isSuperAdmin: false,
  authorizedBranches: [branchA],
  activeBranchId: branchA.id,
  globalPermissions: [],
  branchPermissions: {
    [branchA.id]: ["dashboard:view", "patients:view", "dental_emr:create"],
  },
};

describe("RBAC & Multi-Branch Authorization Engine", () => {
  it("allows Super Admin across all branches and consolidated view", () => {
    expect(canAccessBranch(superAdminCtx, branchA.id)).toBe(true);
    expect(canAccessBranch(superAdminCtx, branchB.id)).toBe(true);
    expect(hasPermission(superAdminCtx, "billing:manage", branchB.id)).toBe(true);
    expect(resolveScopedBranchIds(superAdminCtx)).toBeNull();
    expect(resolveScopedBranchIds(superAdminCtx, branchB.id)).toEqual([branchB.id]);
  });

  it("restricts Branch A dentist strictly to Branch A", () => {
    expect(canAccessBranch(branchADentistCtx, branchA.id)).toBe(true);
    expect(canAccessBranch(branchADentistCtx, branchB.id)).toBe(false);

    expect(hasPermission(branchADentistCtx, "dental_emr:create", branchA.id)).toBe(true);
    expect(hasPermission(branchADentistCtx, "dental_emr:create", branchB.id)).toBe(false);
    expect(hasPermission(branchADentistCtx, "users:create", branchA.id)).toBe(false);

    expect(computeEffectivePermissions(branchADentistCtx, branchB.id)).toEqual([]);
  });

  it("throws ForbiddenError when a branch-restricted user queries another branch", () => {
    expect(resolveScopedBranchIds(branchADentistCtx)).toEqual([branchA.id]);
    expect(() => resolveScopedBranchIds(branchADentistCtx, branchB.id)).toThrow(
      ForbiddenError
    );
  });

  it("scopes ALL request to only authorized branches for non-all-branch staff", () => {
    expect(resolveScopedBranchIds(branchADentistCtx, "ALL")).toEqual([branchA.id]);
    expect(resolveScopedBranchIds(superAdminCtx, "ALL")).toBeNull();
  });
});

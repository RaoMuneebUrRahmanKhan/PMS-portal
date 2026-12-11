import type { PermissionAction, RoleScope } from "@prisma/client";

export interface PermissionDefinition {
  module: string;
  action: PermissionAction;
  code: string;
  description: string;
}

export interface ModuleMetadata {
  key: string;
  label: string;
  group: "overview" | "clinical" | "operations" | "administration";
  phase: number;
  description: string;
}

export const SYSTEM_MODULES: ModuleMetadata[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    group: "overview",
    phase: 1,
    description: "Centralized operational overview and branch metrics",
  },
  {
    key: "branches",
    label: "Branches",
    group: "administration",
    phase: 1,
    description: "Multi-branch clinic locations, schedules, and settings",
  },
  {
    key: "users",
    label: "Staff & Users",
    group: "administration",
    phase: 1,
    description: "Staff accounts, role assignments, and branch access",
  },
  {
    key: "roles",
    label: "Roles & Permissions",
    group: "administration",
    phase: 1,
    description: "Role-based access control and permission matrix",
  },
  {
    key: "audit_logs",
    label: "Audit Logs",
    group: "administration",
    phase: 1,
    description: "System activity trail, security events, and login history",
  },
  {
    key: "settings",
    label: "Settings",
    group: "administration",
    phase: 1,
    description: "Organization configuration, defaults, and security settings",
  },
  {
    key: "patients",
    label: "Patients",
    group: "clinical",
    phase: 2,
    description: "Centralized patient registry, profiles, and medical histories",
  },
  {
    key: "appointments",
    label: "Appointments",
    group: "clinical",
    phase: 2,
    description: "Branch calendars, booking, check-ins, and follow-ups",
  },
  {
    key: "doctors",
    label: "Doctors",
    group: "clinical",
    phase: 2,
    description: "Dental doctor profiles, schedules, and consultation fees",
  },
  {
    key: "dental_emr",
    label: "Dental EMR & Odontogram",
    group: "clinical",
    phase: 3,
    description: "Interactive dental charts, diagnoses, notes, and prescriptions",
  },
  {
    key: "treatments",
    label: "Treatment Plans",
    group: "clinical",
    phase: 3,
    description: "Procedure planning, progress tracking, and estimates",
  },
  {
    key: "laboratory",
    label: "Dental Laboratory",
    group: "operations",
    phase: 4,
    description: "Internal and external lab orders, shades, and delivery tracking",
  },
  {
    key: "pharmacy",
    label: "Pharmacy",
    group: "operations",
    phase: 5,
    description: "Medicine catalogue, prescription dispensing, and batch expiry",
  },
  {
    key: "inventory",
    label: "Inventory",
    group: "operations",
    phase: 5,
    description: "Branch stock levels, movements, suppliers, and transfers",
  },
  {
    key: "billing",
    label: "Billing & Finance",
    group: "operations",
    phase: 6,
    description: "Invoices, partial payments, refunds, and financial ledgers",
  },
  {
    key: "reports",
    label: "Reports & Analytics",
    group: "operations",
    phase: 7,
    description: "Branch-wise and consolidated clinical and financial analytics",
  },
];

const MODULE_ACTIONS: Record<string, PermissionAction[]> = {
  dashboard: ["VIEW"],
  branches: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  users: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  roles: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  audit_logs: ["VIEW", "EXPORT"],
  settings: ["VIEW", "EDIT", "MANAGE"],
  patients: ["VIEW", "CREATE", "EDIT", "DELETE", "EXPORT", "MANAGE"],
  appointments: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  doctors: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  dental_emr: ["VIEW", "CREATE", "EDIT", "EXPORT"],
  treatments: ["VIEW", "CREATE", "EDIT", "DELETE"],
  laboratory: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  pharmacy: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  inventory: ["VIEW", "CREATE", "EDIT", "DELETE", "MANAGE"],
  billing: ["VIEW", "CREATE", "EDIT", "DELETE", "EXPORT", "MANAGE"],
  reports: ["VIEW", "EXPORT"],
};

const ACTION_LABELS: Record<PermissionAction, string> = {
  VIEW: "View",
  CREATE: "Create",
  EDIT: "Edit",
  DELETE: "Delete / Deactivate",
  EXPORT: "Export",
  MANAGE: "Full Manage",
};

export const PERMISSION_CATALOG: PermissionDefinition[] = SYSTEM_MODULES.flatMap(
  (mod) =>
    (MODULE_ACTIONS[mod.key] ?? ["VIEW"]).map((action) => ({
      module: mod.key,
      action,
      code: `${mod.key}:${action.toLowerCase()}`,
      description: `${ACTION_LABELS[action]} ${mod.label.toLowerCase()}`,
    }))
);

export const ALL_PERMISSION_CODES = PERMISSION_CATALOG.map((p) => p.code);

export interface SystemRoleDefinition {
  code: string;
  name: string;
  description: string;
  scope: RoleScope;
  permissions: string[];
}

export const SYSTEM_ROLES: SystemRoleDefinition[] = [
  {
    code: "SUPER_ADMIN",
    name: "Super Admin",
    description:
      "Organization-wide administrator with unrestricted access across all branches and system settings.",
    scope: "ORGANIZATION",
    permissions: ALL_PERMISSION_CODES,
  },
  {
    code: "BRANCH_ADMIN",
    name: "Branch Admin",
    description:
      "Manages operations, staff, schedules, and reporting within assigned branches.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "branches:edit",
      "users:view",
      "users:create",
      "users:edit",
      "roles:view",
      "audit_logs:view",
      "audit_logs:export",
      "settings:view",
      "patients:view",
      "patients:create",
      "patients:edit",
      "patients:delete",
      "patients:export",
      "patients:manage",
      "appointments:view",
      "appointments:create",
      "appointments:edit",
      "appointments:delete",
      "appointments:manage",
      "doctors:view",
      "doctors:create",
      "doctors:edit",
      "doctors:manage",
      "dental_emr:view",
      "treatments:view",
      "laboratory:view",
      "pharmacy:view",
      "inventory:view",
      "billing:view",
      "billing:export",
      "reports:view",
      "reports:export",
    ],
  },
  {
    code: "RECEPTIONIST",
    name: "Receptionist",
    description:
      "Handles patient registration, appointment booking, check-ins, and front-desk billing lookups.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "patients:view",
      "patients:create",
      "patients:edit",
      "patients:manage",
      "appointments:view",
      "appointments:create",
      "appointments:edit",
      "appointments:delete",
      "appointments:manage",
      "doctors:view",
      "billing:view",
      "billing:create",
    ],
  },
  {
    code: "DENTIST",
    name: "Dentist",
    description:
      "Clinical practitioner managing patient consultations, dental EMR, odontograms, treatment plans, and lab orders.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "patients:view",
      "patients:edit",
      "patients:manage",
      "appointments:view",
      "appointments:edit",
      "appointments:manage",
      "doctors:view",
      "dental_emr:view",
      "dental_emr:create",
      "dental_emr:edit",
      "dental_emr:export",
      "treatments:view",
      "treatments:create",
      "treatments:edit",
      "laboratory:view",
      "laboratory:create",
      "pharmacy:view",
    ],
  },
  {
    code: "DENTAL_ASSISTANT",
    name: "Dental Assistant",
    description:
      "Assists dentists with assigned clinical tasks, patient preparation, and vitals recording.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "patients:view",
      "appointments:view",
      "appointments:edit",
      "doctors:view",
      "dental_emr:view",
      "dental_emr:create",
      "treatments:view",
      "laboratory:view",
    ],
  },
  {
    code: "ACCOUNTANT",
    name: "Accountant",
    description:
      "Manages patient invoices, payments, refunds, outstanding balances, and financial reports.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "patients:view",
      "billing:view",
      "billing:create",
      "billing:edit",
      "billing:export",
      "billing:manage",
      "reports:view",
      "reports:export",
      "audit_logs:view",
    ],
  },
  {
    code: "LAB_MANAGER",
    name: "Lab Manager",
    description:
      "Oversees dental laboratory orders, external vendors, technician assignments, and quality approvals.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "patients:view",
      "treatments:view",
      "laboratory:view",
      "laboratory:create",
      "laboratory:edit",
      "laboratory:delete",
      "laboratory:manage",
      "reports:view",
    ],
  },
  {
    code: "LAB_TECHNICIAN",
    name: "Lab Technician",
    description:
      "Executes assigned dental lab fabrication cases and updates production milestones.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "laboratory:view",
      "laboratory:edit",
    ],
  },
  {
    code: "PHARMACIST",
    name: "Pharmacist",
    description:
      "Manages medicine catalogue, prescription-linked dispensing, batch expiry, and pharmacy sales.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "patients:view",
      "pharmacy:view",
      "pharmacy:create",
      "pharmacy:edit",
      "pharmacy:manage",
      "inventory:view",
      "billing:view",
    ],
  },
  {
    code: "INVENTORY_MANAGER",
    name: "Inventory Manager",
    description:
      "Controls clinic stock levels, purchase records, suppliers, and inter-branch stock transfers.",
    scope: "BRANCH",
    permissions: [
      "dashboard:view",
      "branches:view",
      "pharmacy:view",
      "pharmacy:edit",
      "inventory:view",
      "inventory:create",
      "inventory:edit",
      "inventory:delete",
      "inventory:manage",
      "reports:view",
      "reports:export",
    ],
  },
];

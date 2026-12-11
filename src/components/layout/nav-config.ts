export interface NavItemConfig {
  label: string;
  href: string;
  icon:
    | "LayoutDashboard"
    | "Building2"
    | "Users"
    | "ShieldCheck"
    | "ScrollText"
    | "Settings"
    | "UserRound"
    | "CalendarDays"
    | "Stethoscope"
    | "FileHeart"
    | "Grid3x3"
    | "ClipboardList"
    | "FlaskConical"
    | "Pill"
    | "Boxes"
    | "Receipt"
    | "BarChart3";
  permission: string;
  phase: number;
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: "LayoutDashboard",
        permission: "dashboard:view",
        phase: 1,
      },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    items: [
      {
        label: "Branches",
        href: "/branches",
        icon: "Building2",
        permission: "branches:view",
        phase: 1,
      },
      {
        label: "Staff & Users",
        href: "/staff",
        icon: "Users",
        permission: "users:view",
        phase: 1,
      },
      {
        label: "Roles & Permissions",
        href: "/roles",
        icon: "ShieldCheck",
        permission: "roles:view",
        phase: 1,
      },
      {
        label: "Audit Logs",
        href: "/audit-logs",
        icon: "ScrollText",
        permission: "audit_logs:view",
        phase: 1,
      },
      {
        label: "Settings",
        href: "/settings",
        icon: "Settings",
        permission: "dashboard:view",
        phase: 1,
      },
    ],
  },
  {
    id: "clinical",
    label: "Clinical Modules",
    items: [
      {
        label: "Patients",
        href: "/patients",
        icon: "UserRound",
        permission: "patients:view",
        phase: 1,
      },
      {
        label: "Appointments",
        href: "/appointments",
        icon: "CalendarDays",
        permission: "appointments:view",
        phase: 1,
      },
      {
        label: "Doctors",
        href: "/doctors",
        icon: "Stethoscope",
        permission: "doctors:view",
        phase: 1,
      },
      {
        label: "Dental EMR",
        href: "/dental-records",
        icon: "FileHeart",
        permission: "dental_emr:view",
        phase: 3,
      },
      {
        label: "Odontogram",
        href: "/odontogram",
        icon: "Grid3x3",
        permission: "dental_emr:view",
        phase: 3,
      },
      {
        label: "Treatments",
        href: "/treatments",
        icon: "ClipboardList",
        permission: "treatments:view",
        phase: 3,
      },
    ],
  },
  {
    id: "operations",
    label: "Clinic Operations",
    items: [
      {
        label: "Laboratory",
        href: "/laboratory",
        icon: "FlaskConical",
        permission: "laboratory:view",
        phase: 4,
      },
      {
        label: "Pharmacy",
        href: "/pharmacy",
        icon: "Pill",
        permission: "pharmacy:view",
        phase: 5,
      },
      {
        label: "Inventory",
        href: "/inventory",
        icon: "Boxes",
        permission: "inventory:view",
        phase: 5,
      },
      {
        label: "Billing & Finance",
        href: "/billing",
        icon: "Receipt",
        permission: "billing:view",
        phase: 6,
      },
      {
        label: "Reports",
        href: "/reports",
        icon: "BarChart3",
        permission: "reports:view",
        phase: 7,
      },
    ],
  },
];

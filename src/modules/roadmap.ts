export interface PlannedModuleConfig {
  slug: string;
  title: string;
  phase: number;
  phaseName: string;
  permission: string;
  summary: string;
  plannedCapabilities: string[];
  dataModelReadiness: string[];
}

export const PLANNED_MODULES: Record<string, PlannedModuleConfig> = {
  patients: {
    slug: "patients",
    title: "Patient Management",
    phase: 2,
    phaseName: "Phase 2 — Patient & Appointment Management",
    permission: "patients:view",
    summary:
      "Centralized organization-wide patient registry with branch-scoped visits, medical/dental histories, allergies, documents, and account balances.",
    plannedCapabilities: [
      "Organization-wide unique Patient ID (PAT-000001 sequence pre-configured)",
      "Single centralized patient record accessible across authorized branches",
      "Medical & dental history, allergies, medications, and X-ray attachments",
      "Visit timeline and real-time account balance tracking",
    ],
    dataModelReadiness: [
      "SequenceCounter(PATIENT) seeded and ready",
      "patients:view/create/edit/delete/export RBAC permissions active",
      "Branch-level access guards ready for cross-branch visit records",
    ],
  },
  appointments: {
    slug: "appointments",
    title: "Appointment Management",
    phase: 2,
    phaseName: "Phase 2 — Patient & Appointment Management",
    permission: "appointments:view",
    summary:
      "Branch-wise scheduling calendar with doctor availability enforcement, walk-in registration, check-in workflow, reminders, and no-show tracking.",
    plannedCapabilities: [
      "Conflict-free doctor scheduling per branch",
      "Status lifecycle: Scheduled → Confirmed → Checked-in → In Consultation → Completed",
      "Walk-ins, rescheduling, cancellations, no-shows, and follow-up reminders",
    ],
    dataModelReadiness: [
      "Branch timezone (Asia/Karachi) and operating hours configured per branch",
      "appointments:* permissions enforced across Receptionist, Dentist, and Branch Admin roles",
    ],
  },
  doctors: {
    slug: "doctors",
    title: "Dental Doctor Management",
    phase: 2,
    phaseName: "Phase 2 — Patient & Appointment Management",
    permission: "doctors:view",
    summary:
      "Dental specialist profiles, qualifications, multi-branch working schedules, consultation & treatment charges, leave tracking, and performance reports.",
    plannedCapabilities: [
      "Doctor clinical credentials, specializations, and branch assignments",
      "Configurable working hours, leave blocks, and procedure fee schedules",
      "Doctor-wise appointment history and revenue attribution",
    ],
    dataModelReadiness: [
      "DENTIST and DENTAL_ASSISTANT roles seeded with branch-scoped staff records",
      "doctors:view/create/edit/delete permissions configured",
    ],
  },
  "dental-records": {
    slug: "dental-records",
    title: "Dental EMR (Electronic Medical Records)",
    phase: 3,
    phaseName: "Phase 3 — Dental Clinical Management",
    permission: "dental_emr:view",
    summary:
      "Versioned clinical records capturing chief complaints, examinations, diagnoses, clinical notes, prescriptions, and imaging attachments.",
    plannedCapabilities: [
      "Immutable completed consultation records with full edit audit trail",
      "Structured examination, diagnosis, treatment notes, and Rx generation",
      "Private S3-compatible signed URL storage for dental X-rays and clinical images",
    ],
    dataModelReadiness: [
      "SequenceCounter(PRESCRIPTION) seeded",
      "AuditLog infrastructure active for every clinical mutation",
      "dental_emr:* permissions configured for clinical roles",
    ],
  },
  odontogram: {
    slug: "odontogram",
    title: "Interactive Odontogram",
    phase: 3,
    phaseName: "Phase 3 — Dental Clinical Management",
    permission: "dental_emr:view",
    summary:
      "Interactive tooth-by-tooth and surface-level dental charting supporting both FDI and Universal numbering with full historical snapshots.",
    plannedCapabilities: [
      "Interactive individual tooth & surface selection (Mesial, Distal, Occlusal, Buccal, Lingual)",
      "FDI and Universal numbering toggle (org default configurable in Settings)",
      "Track caries, restorations, RCT, extractions, crowns, bridges, missing teeth, and before/after imagery",
    ],
    dataModelReadiness: [
      "Organization.toothNumberingSystem (FDI / UNIVERSAL) live in Settings",
      "dental_emr:view/create/edit permissions active",
    ],
  },
  treatments: {
    slug: "treatments",
    title: "Treatment Planning",
    phase: 3,
    phaseName: "Phase 3 — Dental Clinical Management",
    permission: "treatments:view",
    summary:
      "Multi-procedure dental treatment plans with doctor assignment, cost estimates, staged completion records, and patient approval workflows.",
    plannedCapabilities: [
      "Procedure catalog (scaling, fillings, RCT, implants, crowns, orthodontics, whitening)",
      "Lifecycle: Proposed → Accepted → In Progress → Completed (+ Rejected / On Hold)",
      "Authorized completion records linked directly to billing and laboratory orders",
    ],
    dataModelReadiness: [
      "Organization currency (PKR) configured",
      "treatments:view/create/edit/delete permissions active",
    ],
  },
  laboratory: {
    slug: "laboratory",
    title: "Dental Laboratory Management",
    phase: 4,
    phaseName: "Phase 4 — Laboratory Management",
    permission: "laboratory:view",
    summary:
      "End-to-end tracking for internal and external dental lab orders covering crowns, bridges, dentures, implants, shade selection, and rework.",
    plannedCapabilities: [
      "Orders linked directly to patient, tooth numbers, and treatment plans",
      "Internal technician & external lab vendor assignment with expected delivery dates",
      "Full 7-step workflow from doctor creation to quality verification and rework tracking",
    ],
    dataModelReadiness: [
      "SequenceCounter(LAB_ORDER) seeded",
      "LAB_MANAGER and LAB_TECHNICIAN roles & permissions active",
    ],
  },
  pharmacy: {
    slug: "pharmacy",
    title: "Pharmacy Management",
    phase: 5,
    phaseName: "Phase 5 — Pharmacy & Inventory",
    permission: "pharmacy:view",
    summary:
      "In-house multi-branch pharmacy with medicine catalogue, batch & expiry enforcement, prescription-linked dispensing, and sales/returns.",
    plannedCapabilities: [
      "Medicine catalogue by category, brand, and generic name",
      "Strict batch expiry protection preventing expired medicine dispensing",
      "Transaction-safe prescription-linked dispensing deducting branch stock",
    ],
    dataModelReadiness: [
      "PHARMACIST role and pharmacy:* permissions active",
      "Multi-branch entity model ready for branch-wise pharmacy stock",
    ],
  },
  inventory: {
    slug: "inventory",
    title: "Inventory & Branch Transfers",
    phase: 5,
    phaseName: "Phase 5 — Pharmacy & Inventory",
    permission: "inventory:view",
    summary:
      "Movement-ledger inventory management per branch with supplier procurement, low-stock & expiry alerts, and inter-branch stock transfers.",
    plannedCapabilities: [
      "Immutable stock_movements ledger (never silent quantity overwrites)",
      "Atomic inter-branch stock transfers with dispatch and receipt confirmation",
      "Automated low-stock and approaching-expiry notifications",
    ],
    dataModelReadiness: [
      "INVENTORY_MANAGER role and inventory:* permissions active",
      "Multi-branch schema and AuditLog transaction wrappers ready",
    ],
  },
  billing: {
    slug: "billing",
    title: "Billing & Financial Management",
    phase: 6,
    phaseName: "Phase 6 — Billing & Finance",
    permission: "billing:view",
    summary:
      "Transactional patient invoicing across consultations, procedures, lab fees, and pharmacy sales with partial payments, refunds, and printable receipts.",
    plannedCapabilities: [
      "Consolidated invoices supporting Cash, Debit/Credit Card, and Bank Transfer",
      "Partial payments with automatic outstanding balance ledger updates",
      "Separate auditable refund transactions and printable PDF invoices/receipts",
    ],
    dataModelReadiness: [
      "SequenceCounter(INVOICE) seeded and PKR currency active",
      "ACCOUNTANT role and billing:* permissions active",
    ],
  },
  reports: {
    slug: "reports",
    title: "Reports & Analytics",
    phase: 7,
    phaseName: "Phase 7 — Analytics & Automation",
    permission: "reports:view",
    summary:
      "Branch-wise and consolidated executive analytics across patient volume, clinical procedures, doctor performance, lab turnaround, and financial revenue.",
    plannedCapabilities: [
      "Daily & monthly branch-wise and consolidated revenue reporting",
      "Doctor performance, treatment mix, outstanding balances, and lab/pharmacy KPIs",
      "Permission-gated CSV/PDF exports and scheduled background digests",
    ],
    dataModelReadiness: [
      "Branch Switcher consolidated vs single-branch scoping live",
      "reports:view and reports:export permissions enforced",
    ],
  },
};

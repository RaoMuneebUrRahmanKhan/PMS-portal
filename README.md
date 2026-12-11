# DaVinci Dental PMS — Phase 1 Foundation

Production-oriented modular monolith for **DaVinci Dental Clinics**, built with Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, PostgreSQL, Prisma, and Auth.js.

## Implemented in Phase 1
- **Authentication & Database-Backed Sessions**: Auth.js credentials login with bcrypt password hashing, `UserSession` persistence, instant session revocation, login history tracking, and forgot-password audit workflow.
- **Multi-Branch Database Architecture**: Organization & Branch core with HQ protection, operating hours, atomic sequence counters (`EMP-XXXX`, plus pre-provisioned `PAT`, `INV`, `LAB`, `RX` counters for Phases 2–6), and PostgreSQL migrations.
- **RBAC with Branch-Level Permissions**: All 10 SRS roles (`SUPER_ADMIN`, `BRANCH_ADMIN`, `RECEPTIONIST`, `DENTIST`, `DENTAL_ASSISTANT`, `ACCOUNTANT`, `LAB_MANAGER`, `LAB_TECHNICIAN`, `PHARMACIST`, `INVENTORY_MANAGER`) and 70+ module×action permissions enforced server-side across every API route and Server Component.
- **Working Modules**:
  - Live Operations Dashboard (`/dashboard`) with branch-scoped KPIs, role distribution chart (Recharts), branch overview, and recent audit trail
  - Branch Management (`/branches`, `/branches/[id]`) with CRUD, filters, HQ safeguards, and assigned staff rosters
  - Staff & User Management (`/staff`) with TanStack Table, multi-branch/role assignment, anti-escalation guards, and session/login history inspection
  - Roles & Permissions (`/roles`) with interactive module×action matrix and custom role support
  - Audit Logs & Login History (`/audit-logs`) with JSON diff inspection and permission-gated CSV export
  - Settings & Security (`/settings`) with organization defaults (`PKR`, `Asia/Karachi`, `FDI`/`UNIVERSAL`), password change, and personal session revocation
  - Extensible permission-gated route shells for Phases 2–7 (`/patients`, `/appointments`, `/doctors`, `/dental-records`, `/odontogram`, `/treatments`, `/laboratory`, `/pharmacy`, `/inventory`, `/billing`, `/reports`)

## Seeded Development Accounts
All seeded accounts share the development password: `DaVinci@2026!`

| Role | Scope | Email |
| :--- | :--- | :--- |
| Super Admin | All Branches (Consolidated) | `admin@davincidental.pk` |
| Branch Admin | Gulberg HQ Only (`DV-LHR-01`) | `gulberg.admin@davincidental.pk` |
| Branch Admin | DHA Phase 6 Only (`DV-LHR-02`) | `dha.admin@davincidental.pk` |
| Dentist | Gulberg HQ Only (`DV-LHR-01`) | `dr.hamza@davincidental.pk` |
| Dentist | DHA Phase 6 + Islamabad | `dr.zara@davincidental.pk` |
| Receptionist | DHA Phase 6 Only (`DV-LHR-02`) | `reception.dha@davincidental.pk` |
| Accountant | Gulberg HQ + Islamabad | `finance@davincidental.pk` |
| Lab Manager | Gulberg HQ (`DV-LHR-01`) | `lab.manager@davincidental.pk` |
| Pharmacist | Islamabad (`DV-ISB-01`) | `pharmacy.isb@davincidental.pk` |

## Commands
```bash
# Start PostgreSQL (via Docker, or local ~/.local/pgsql)
docker compose up -d

# Run migrations & seed
npm run db:migrate
npm run db:seed

# Start development server
npm run dev

# Verification & tests
npm run typecheck
npm run lint
npm test
npm run build
```

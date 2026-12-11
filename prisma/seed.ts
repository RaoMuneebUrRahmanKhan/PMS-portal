import {
  PrismaClient,
  BranchType,
  UserStatus,
  Gender,
  PatientStatus,
  DoctorStatus,
  LeaveType,
  LeaveStatus,
  AppointmentTypeCode,
  AppointmentStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { PERMISSION_CATALOG, SYSTEM_ROLES } from "../src/lib/rbac-catalog";

const prisma = new PrismaClient();

export const DEMO_PASSWORD = "DaVinci@2026!";

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function buildDateAtTime(daysFromToday: number, hours: number, minutes: number): Date {
  const now = new Date();
  const d = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysFromToday,
    hours,
    minutes,
    0,
    0
  );
  return d;
}

export async function seedDatabase(client: PrismaClient = prisma) {
  console.log("Seeding DaVinci Dental PMS (Phase 1 + Phase 2 Development Seed)...");

  // 1. Organization
  const org = await client.organization.upsert({
    where: { slug: "davinci-dental" },
    update: {},
    create: {
      name: "DaVinci Dental Clinics",
      slug: "davinci-dental",
      code: "DV-ORG",
      currency: "PKR",
      timezone: "Asia/Karachi",
      toothNumberingSystem: "FDI",
      phone: "+92-42-35751100",
      email: "operations@davincidental.pk",
      website: "https://davincidental.pk",
      address: "Plot 44-B, Main Boulevard Gulberg III, Lahore, Pakistan",
      isActive: true,
    },
  });

  // 2. Sequence Counters
  const sequences = [
    { key: "EMPLOYEE", prefix: "EMP", currentValue: 10, padding: 4 },
    { key: "PATIENT", prefix: "PAT", currentValue: 6, padding: 6 },
    { key: "DOCTOR", prefix: "DOC", currentValue: 4, padding: 4 },
    { key: "APPOINTMENT", prefix: "APT", currentValue: 8, padding: 6 },
    { key: "INVOICE", prefix: "INV", currentValue: 0, padding: 6 },
    { key: "LAB_ORDER", prefix: "LAB", currentValue: 0, padding: 5 },
    { key: "PRESCRIPTION", prefix: "RX", currentValue: 0, padding: 6 },
  ];

  for (const seq of sequences) {
    const existingSeq = await client.sequenceCounter.findUnique({
      where: { organizationId_key: { organizationId: org.id, key: seq.key } },
    });
    if (!existingSeq) {
      await client.sequenceCounter.create({
        data: {
          organizationId: org.id,
          key: seq.key,
          prefix: seq.prefix,
          currentValue: seq.currentValue,
          padding: seq.padding,
        },
      });
    } else if (existingSeq.currentValue < seq.currentValue) {
      await client.sequenceCounter.update({
        where: { id: existingSeq.id },
        data: { currentValue: seq.currentValue },
      });
    }
  }

  // 3. Branches
  const defaultHours = {
    monday: "09:00 - 21:00",
    tuesday: "09:00 - 21:00",
    wednesday: "09:00 - 21:00",
    thursday: "09:00 - 21:00",
    friday: "09:00 - 21:00",
    saturday: "10:00 - 20:00",
    sunday: "Closed",
  };

  const branchSeedData = [
    {
      code: "DV-LHR-01",
      name: "Gulberg Main Clinic (HQ)",
      type: BranchType.MAIN,
      phone: "+92-42-35751101",
      email: "gulberg@davincidental.pk",
      address: "Plot 44-B, Main Boulevard Gulberg III",
      city: "Lahore",
      state: "Punjab",
      postalCode: "54660",
      country: "Pakistan",
      timezone: "Asia/Karachi",
      operatingHours: defaultHours,
      isHeadquarters: true,
      isActive: true,
    },
    {
      code: "DV-LHR-02",
      name: "DHA Phase 6 Clinic",
      type: BranchType.CLINIC,
      phone: "+92-42-37182202",
      email: "dha6@davincidental.pk",
      address: "Plaza 18, CCA Sector C, DHA Phase 6",
      city: "Lahore",
      state: "Punjab",
      postalCode: "54792",
      country: "Pakistan",
      timezone: "Asia/Karachi",
      operatingHours: defaultHours,
      isHeadquarters: false,
      isActive: true,
    },
    {
      code: "DV-ISB-01",
      name: "F-7 Markaz Flagship",
      type: BranchType.CLINIC,
      phone: "+92-51-2654303",
      email: "islamabad@davincidental.pk",
      address: "Suite 204, Jinnah Super Market, Sector F-7",
      city: "Islamabad",
      state: "ICT",
      postalCode: "44000",
      country: "Pakistan",
      timezone: "Asia/Karachi",
      operatingHours: {
        ...defaultHours,
        saturday: "10:00 - 18:00",
      },
      isHeadquarters: false,
      isActive: true,
    },
  ];

  const branchesByCode = new Map<string, { id: string; code: string; name: string }>();
  for (const b of branchSeedData) {
    const branch = await client.branch.upsert({
      where: { organizationId_code: { organizationId: org.id, code: b.code } },
      update: {},
      create: {
        organizationId: org.id,
        ...b,
      },
    });
    branchesByCode.set(branch.code, branch);
  }

  const gulberg = branchesByCode.get("DV-LHR-01")!;
  const dha = branchesByCode.get("DV-LHR-02")!;
  const islamabad = branchesByCode.get("DV-ISB-01")!;

  // 4. Permissions (including new Phase 2 permissions)
  const permissionByCode = new Map<string, string>();
  for (const p of PERMISSION_CATALOG) {
    const perm = await client.permission.upsert({
      where: { code: p.code },
      update: { description: p.description },
      create: {
        module: p.module,
        action: p.action,
        code: p.code,
        description: p.description,
      },
    });
    permissionByCode.set(perm.code, perm.id);
  }

  // 5. System Roles & Role Permissions
  const roleByCode = new Map<string, string>();
  for (const roleDef of SYSTEM_ROLES) {
    const role = await client.role.upsert({
      where: { organizationId_code: { organizationId: org.id, code: roleDef.code } },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope,
      },
      create: {
        organizationId: org.id,
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope,
        isSystem: true,
        isActive: true,
      },
    });
    roleByCode.set(role.code, role.id);

    for (const permCode of roleDef.permissions) {
      const permId = permissionByCode.get(permCode);
      if (!permId) continue;
      await client.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // 6. Staff Users (Phase 1)
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const usersSeed = [
    {
      employeeCode: "EMP-0001",
      email: "admin@davincidental.pk",
      firstName: "Amina",
      lastName: "Qureshi",
      phone: "+92-300-8411001",
      jobTitle: "Chief Operating Officer",
      status: UserStatus.ACTIVE,
      allBranchesAccess: true,
      defaultBranchId: gulberg.id,
      branches: [
        { branchId: gulberg.id, isPrimary: true },
        { branchId: dha.id, isPrimary: false },
        { branchId: islamabad.id, isPrimary: false },
      ],
      roles: [{ roleCode: "SUPER_ADMIN", branchId: null as string | null }],
    },
    {
      employeeCode: "EMP-0002",
      email: "gulberg.admin@davincidental.pk",
      firstName: "Bilal",
      lastName: "Mahmood",
      phone: "+92-300-8411002",
      jobTitle: "Gulberg Branch Manager",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: gulberg.id,
      branches: [{ branchId: gulberg.id, isPrimary: true }],
      roles: [{ roleCode: "BRANCH_ADMIN", branchId: gulberg.id }],
    },
    {
      employeeCode: "EMP-0003",
      email: "dha.admin@davincidental.pk",
      firstName: "Sana",
      lastName: "Tariq",
      phone: "+92-300-8411003",
      jobTitle: "DHA Phase 6 Branch Manager",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: dha.id,
      branches: [{ branchId: dha.id, isPrimary: true }],
      roles: [{ roleCode: "BRANCH_ADMIN", branchId: dha.id }],
    },
    {
      employeeCode: "EMP-0004",
      email: "dr.hamza@davincidental.pk",
      firstName: "Dr. Hamza",
      lastName: "Siddiqui",
      phone: "+92-321-4100004",
      jobTitle: "Senior Endodontist",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: gulberg.id,
      branches: [{ branchId: gulberg.id, isPrimary: true }],
      roles: [{ roleCode: "DENTIST", branchId: gulberg.id }],
    },
    {
      employeeCode: "EMP-0005",
      email: "dr.zara@davincidental.pk",
      firstName: "Dr. Zara",
      lastName: "Malik",
      phone: "+92-321-4100005",
      jobTitle: "Orthodontist",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: dha.id,
      branches: [
        { branchId: dha.id, isPrimary: true },
        { branchId: islamabad.id, isPrimary: false },
      ],
      roles: [
        { roleCode: "DENTIST", branchId: dha.id },
        { roleCode: "DENTIST", branchId: islamabad.id },
      ],
    },
    {
      employeeCode: "EMP-0006",
      email: "reception.dha@davincidental.pk",
      firstName: "Hira",
      lastName: "Nadeem",
      phone: "+92-333-4200006",
      jobTitle: "Front Desk Coordinator",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: dha.id,
      branches: [{ branchId: dha.id, isPrimary: true }],
      roles: [{ roleCode: "RECEPTIONIST", branchId: dha.id }],
    },
    {
      employeeCode: "EMP-0007",
      email: "finance@davincidental.pk",
      firstName: "Usman",
      lastName: "Farooq",
      phone: "+92-301-4300007",
      jobTitle: "Senior Clinic Accountant",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: gulberg.id,
      branches: [
        { branchId: gulberg.id, isPrimary: true },
        { branchId: islamabad.id, isPrimary: false },
      ],
      roles: [
        { roleCode: "ACCOUNTANT", branchId: gulberg.id },
        { roleCode: "ACCOUNTANT", branchId: islamabad.id },
      ],
    },
    {
      employeeCode: "EMP-0008",
      email: "lab.manager@davincidental.pk",
      firstName: "Kamran",
      lastName: "Javed",
      phone: "+92-302-4400008",
      jobTitle: "Central Dental Lab Manager",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: gulberg.id,
      branches: [{ branchId: gulberg.id, isPrimary: true }],
      roles: [{ roleCode: "LAB_MANAGER", branchId: gulberg.id }],
    },
    {
      employeeCode: "EMP-0009",
      email: "pharmacy.isb@davincidental.pk",
      firstName: "Ayesha",
      lastName: "Rehman",
      phone: "+92-345-5500009",
      jobTitle: "Lead Clinical Pharmacist",
      status: UserStatus.ACTIVE,
      allBranchesAccess: false,
      defaultBranchId: islamabad.id,
      branches: [{ branchId: islamabad.id, isPrimary: true }],
      roles: [{ roleCode: "PHARMACIST", branchId: islamabad.id }],
    },
    {
      employeeCode: "EMP-0010",
      email: "inactive.staff@davincidental.pk",
      firstName: "Tariq",
      lastName: "Aziz",
      phone: "+92-300-4600010",
      jobTitle: "Former Dental Assistant",
      status: UserStatus.INACTIVE,
      allBranchesAccess: false,
      defaultBranchId: gulberg.id,
      branches: [{ branchId: gulberg.id, isPrimary: true }],
      roles: [{ roleCode: "DENTAL_ASSISTANT", branchId: gulberg.id }],
    },
  ];

  const createdUsers = new Map<string, string>();
  for (const u of usersSeed) {
    const user = await client.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        organizationId: org.id,
        employeeCode: u.employeeCode,
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        jobTitle: u.jobTitle,
        status: u.status,
        allBranchesAccess: u.allBranchesAccess,
        defaultBranchId: u.defaultBranchId,
        passwordChangedAt: new Date(),
      },
    });
    createdUsers.set(u.email, user.id);

    for (const b of u.branches) {
      await client.userBranch.upsert({
        where: { userId_branchId: { userId: user.id, branchId: b.branchId } },
        update: {},
        create: {
          userId: user.id,
          branchId: b.branchId,
          isPrimary: b.isPrimary,
          isActive: true,
        },
      });
    }

    for (const r of u.roles) {
      const roleId = roleByCode.get(r.roleCode);
      if (!roleId) continue;
      const existingRole = await client.userRole.findFirst({
        where: { userId: user.id, roleId, branchId: r.branchId },
      });
      if (!existingRole) {
        await client.userRole.create({
          data: { userId: user.id, roleId, branchId: r.branchId },
        });
      }
    }
  }

  const adminId = createdUsers.get("admin@davincidental.pk")!;
  const gulbergAdminId = createdUsers.get("gulberg.admin@davincidental.pk")!;

  // 7. Appointment Types (Core Catalog)
  const appointmentTypeCatalog: {
    code: AppointmentTypeCode;
    name: string;
    defaultDurationMinutes: number;
    colorHex: string;
  }[] = [
    {
      code: AppointmentTypeCode.INITIAL_CONSULTATION,
      name: "Initial Consultation",
      defaultDurationMinutes: 30,
      colorHex: "#0d9488",
    },
    {
      code: AppointmentTypeCode.FOLLOW_UP,
      name: "Follow-up",
      defaultDurationMinutes: 20,
      colorHex: "#0284c7",
    },
    {
      code: AppointmentTypeCode.DENTAL_EXAMINATION,
      name: "Dental Examination",
      defaultDurationMinutes: 30,
      colorHex: "#2563eb",
    },
    {
      code: AppointmentTypeCode.CLEANING,
      name: "Scaling & Cleaning",
      defaultDurationMinutes: 45,
      colorHex: "#059669",
    },
    {
      code: AppointmentTypeCode.ROOT_CANAL,
      name: "Root Canal Treatment",
      defaultDurationMinutes: 60,
      colorHex: "#d97706",
    },
    {
      code: AppointmentTypeCode.EXTRACTION,
      name: "Tooth Extraction",
      defaultDurationMinutes: 45,
      colorHex: "#e11d48",
    },
    {
      code: AppointmentTypeCode.OTHER_PROCEDURE,
      name: "Other Dental Procedure",
      defaultDurationMinutes: 30,
      colorHex: "#64748b",
    },
  ];

  const appointmentTypesByCode = new Map<AppointmentTypeCode, string>();
  for (const t of appointmentTypeCatalog) {
    const row = await client.appointmentType.upsert({
      where: { organizationId_code: { organizationId: org.id, code: t.code } },
      update: { name: t.name, defaultDurationMinutes: t.defaultDurationMinutes },
      create: {
        organizationId: org.id,
        ...t,
        isActive: true,
      },
    });
    appointmentTypesByCode.set(t.code, row.id);
  }

  // 8. Phase 2 Development Seed: Doctors, Multi-Branch Fees, Schedules & Leaves
  const doctorsSeed = [
    {
      doctorCode: "DOC-0001",
      userId: createdUsers.get("dr.hamza@davincidental.pk") ?? null,
      firstName: "Hamza",
      lastName: "Siddiqui",
      email: "dr.hamza@davincidental.pk",
      phone: "+92-321-4100004",
      qualifications: "BDS, FCPS (Operative Dentistry & Endodontics)",
      specialization: "Endodontics & Restorative Dentistry",
      licenseNumber: "PMDC-44120-D",
      experienceYears: 11,
      defaultConsultationFee: 3500,
      bio: "Senior endodontist specializing in microscopic root canal therapy and complex restorations.",
      status: DoctorStatus.ACTIVE,
      branches: [
        { branchId: gulberg.id, consultationFee: 3500, slotDurationMinutes: 30, isPrimary: true },
      ],
      schedules: [
        // Gulberg Mon–Sat 09:00-18:00 (break 13:00-14:00)
        ...[1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          branchId: gulberg.id,
          dayOfWeek,
          isWorking: true,
          startTime: "09:00",
          endTime: "18:00",
          breakStartTime: "13:00",
          breakEndTime: "14:00",
          slotDurationMinutes: 30,
        })),
      ],
    },
    {
      doctorCode: "DOC-0002",
      userId: createdUsers.get("dr.zara@davincidental.pk") ?? null,
      firstName: "Zara",
      lastName: "Malik",
      email: "dr.zara@davincidental.pk",
      phone: "+92-321-4100005",
      qualifications: "BDS, M.Orth (RCS Edinburgh)",
      specialization: "Orthodontics & Aligners",
      licenseNumber: "PMDC-51892-D",
      experienceYears: 9,
      defaultConsultationFee: 4000,
      bio: "Specialist in clear aligner therapy and adolescent/adult orthodontics across Lahore and Islamabad.",
      status: DoctorStatus.ACTIVE,
      branches: [
        { branchId: dha.id, consultationFee: 4000, slotDurationMinutes: 30, isPrimary: true },
        { branchId: islamabad.id, consultationFee: 4500, slotDurationMinutes: 30, isPrimary: false },
      ],
      schedules: [
        // DHA Mon-Thu 10:00-18:00
        ...[1, 2, 3, 4].map((dayOfWeek) => ({
          branchId: dha.id,
          dayOfWeek,
          isWorking: true,
          startTime: "10:00",
          endTime: "18:00",
          breakStartTime: "13:30",
          breakEndTime: "14:30",
          slotDurationMinutes: 30,
        })),
        // Islamabad Fri-Sat 10:00-17:00
        ...[5, 6].map((dayOfWeek) => ({
          branchId: islamabad.id,
          dayOfWeek,
          isWorking: true,
          startTime: "10:00",
          endTime: "17:00",
          breakStartTime: "13:00",
          breakEndTime: "14:00",
          slotDurationMinutes: 30,
        })),
      ],
    },
    {
      doctorCode: "DOC-0003",
      userId: null,
      firstName: "Omar",
      lastName: "Farooq",
      email: "dr.omar@davincidental.pk",
      phone: "+92-300-4920003",
      qualifications: "BDS, FDS RCS (Oral & Maxillofacial Surgery)",
      specialization: "Implantology & Oral Surgery",
      licenseNumber: "PMDC-39811-D",
      experienceYears: 14,
      defaultConsultationFee: 4500,
      bio: "Dental implantologist and oral surgeon practicing across Gulberg HQ and DHA Phase 6.",
      status: DoctorStatus.ACTIVE,
      branches: [
        { branchId: gulberg.id, consultationFee: 4500, slotDurationMinutes: 30, isPrimary: true },
        { branchId: dha.id, consultationFee: 5000, slotDurationMinutes: 30, isPrimary: false },
      ],
      schedules: [
        ...[1, 3, 5].map((dayOfWeek) => ({
          branchId: gulberg.id,
          dayOfWeek,
          isWorking: true,
          startTime: "11:00",
          endTime: "19:00",
          breakStartTime: "14:00",
          breakEndTime: "15:00",
          slotDurationMinutes: 30,
        })),
        ...[2, 4, 6].map((dayOfWeek) => ({
          branchId: dha.id,
          dayOfWeek,
          isWorking: true,
          startTime: "11:00",
          endTime: "19:00",
          breakStartTime: "14:00",
          breakEndTime: "15:00",
          slotDurationMinutes: 30,
        })),
      ],
    },
    {
      doctorCode: "DOC-0004",
      userId: null,
      firstName: "Mahnoor",
      lastName: "Raza",
      email: "dr.mahnoor@davincidental.pk",
      phone: "+92-333-5120004",
      qualifications: "BDS, RDS (Cosmetic & General Dentistry)",
      specialization: "General & Aesthetic Dentistry",
      licenseNumber: "PMDC-60214-D",
      experienceYears: 6,
      defaultConsultationFee: 2500,
      bio: "Preventive care, veneers, teeth whitening, and family dentistry at F-7 Markaz Flagship.",
      status: DoctorStatus.ACTIVE,
      branches: [
        { branchId: islamabad.id, consultationFee: 2500, slotDurationMinutes: 30, isPrimary: true },
      ],
      schedules: [
        ...[1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          branchId: islamabad.id,
          dayOfWeek,
          isWorking: true,
          startTime: "09:30",
          endTime: "17:30",
          breakStartTime: "13:00",
          breakEndTime: "14:00",
          slotDurationMinutes: 30,
        })),
      ],
    },
  ];

  const doctorsByCode = new Map<string, string>();
  for (const d of doctorsSeed) {
    const doc = await client.doctor.upsert({
      where: { organizationId_doctorCode: { organizationId: org.id, doctorCode: d.doctorCode } },
      update: {},
      create: {
        organizationId: org.id,
        userId: d.userId,
        doctorCode: d.doctorCode,
        firstName: d.firstName,
        lastName: d.lastName,
        email: d.email,
        phone: d.phone,
        qualifications: d.qualifications,
        specialization: d.specialization,
        licenseNumber: d.licenseNumber,
        experienceYears: d.experienceYears,
        defaultConsultationFee: d.defaultConsultationFee,
        bio: d.bio,
        status: d.status,
      },
    });
    doctorsByCode.set(doc.doctorCode, doc.id);

    for (const db of d.branches) {
      await client.doctorBranch.upsert({
        where: { doctorId_branchId: { doctorId: doc.id, branchId: db.branchId } },
        update: {},
        create: {
          doctorId: doc.id,
          branchId: db.branchId,
          consultationFee: db.consultationFee,
          slotDurationMinutes: db.slotDurationMinutes,
          isPrimary: db.isPrimary,
          isActive: true,
        },
      });
    }

    for (const s of d.schedules) {
      await client.doctorSchedule.upsert({
        where: {
          doctorId_branchId_dayOfWeek: {
            doctorId: doc.id,
            branchId: s.branchId,
            dayOfWeek: s.dayOfWeek,
          },
        },
        update: {},
        create: {
          doctorId: doc.id,
          branchId: s.branchId,
          dayOfWeek: s.dayOfWeek,
          isWorking: s.isWorking,
          startTime: s.startTime,
          endTime: s.endTime,
          breakStartTime: s.breakStartTime,
          breakEndTime: s.breakEndTime,
          slotDurationMinutes: s.slotDurationMinutes,
        },
      });
    }
  }

  // Sample approved future leave for Dr. Hamza (14 days from today)
  const drHamzaId = doctorsByCode.get("DOC-0001")!;
  const drZaraId = doctorsByCode.get("DOC-0002")!;
  const drOmarId = doctorsByCode.get("DOC-0003")!;
  const drMahnoorId = doctorsByCode.get("DOC-0004")!;

  const existingLeaveCount = await client.doctorLeave.count({
    where: { organizationId: org.id },
  });
  if (existingLeaveCount === 0) {
    await client.doctorLeave.create({
      data: {
        organizationId: org.id,
        doctorId: drHamzaId,
        branchId: gulberg.id,
        startDate: buildDateAtTime(14, 0, 0),
        endDate: buildDateAtTime(16, 23, 59),
        leaveType: LeaveType.CONFERENCE,
        status: LeaveStatus.APPROVED,
        reason: "Pakistan International Dental Conference (Dev Seed)",
      },
    });
  }

  // 9. Phase 2 Development Seed: Patients (Centralized Identity + Multi-Branch Access)
  const patientsSeed = [
    {
      patientCode: "PAT-000001",
      registeredBranchId: gulberg.id,
      firstName: "Salman",
      lastName: "Ahmed",
      dateOfBirth: new Date("1989-04-15"),
      gender: Gender.MALE,
      phone: "+92-300-4112233",
      email: "salman.ahmed@example.pk",
      address: "House 21-A, Model Town",
      city: "Lahore",
      bloodGroup: "B+",
      status: PatientStatus.ACTIVE,
      medicalHistory: {
        allergies: ["Penicillin"],
        chronicConditions: ["Mild Hypertension"],
        currentMedications: ["Amlodipine 5mg"],
        surgicalHistory: "Appendectomy (2018)",
        notes: "Monitor blood pressure prior to local anesthesia.",
      },
      dentalHistory: {
        previousTreatments: "Composite restoration on #16 (2024)",
        chiefComplaints: "Cold sensitivity on upper right molar",
        oralHygieneNotes: "Brushes twice daily, occasional flossing",
        lastDentalVisit: "2025-11-10",
        smokingStatus: "Non-smoker",
      },
      emergencyContact: {
        name: "Nadia Salman",
        relationship: "Spouse",
        phone: "+92-300-4112234",
      },
      branchAccessIds: [gulberg.id, dha.id], // Multi-branch patient!
    },
    {
      patientCode: "PAT-000002",
      registeredBranchId: gulberg.id,
      firstName: "Fatima",
      lastName: "Noor",
      dateOfBirth: new Date("1996-09-22"),
      gender: Gender.FEMALE,
      phone: "+92-321-8899001",
      email: "fatima.noor@example.pk",
      address: "Apartment 8B, Gulberg III",
      city: "Lahore",
      bloodGroup: "O+",
      status: PatientStatus.ACTIVE,
      medicalHistory: {
        allergies: [],
        chronicConditions: [],
        currentMedications: [],
        notes: "No known drug allergies.",
      },
      dentalHistory: {
        previousTreatments: "Routine scaling (2025)",
        chiefComplaints: "Annual checkup & scaling",
        oralHygieneNotes: "Good oral hygiene",
        smokingStatus: "Non-smoker",
      },
      emergencyContact: {
        name: "Hassan Noor",
        relationship: "Brother",
        phone: "+92-321-8899002",
      },
      branchAccessIds: [gulberg.id],
    },
    {
      patientCode: "PAT-000003",
      registeredBranchId: dha.id,
      firstName: "Zainab",
      lastName: "Kashif",
      dateOfBirth: new Date("2004-02-11"),
      gender: Gender.FEMALE,
      phone: "+92-333-4556677",
      email: "zainab.kashif@example.pk",
      address: "House 104, Street 6, DHA Phase 6",
      city: "Lahore",
      bloodGroup: "A+",
      status: PatientStatus.ACTIVE,
      medicalHistory: {
        allergies: ["Latex"],
        chronicConditions: [],
        currentMedications: [],
        notes: "Use nitrile gloves only.",
      },
      dentalHistory: {
        previousTreatments: "Clear aligner orthodontic evaluation",
        chiefComplaints: "Lower anterior crowding",
        oralHygieneNotes: "Excellent compliance",
        smokingStatus: "Non-smoker",
      },
      emergencyContact: {
        name: "Kashif Mahmood",
        relationship: "Father",
        phone: "+92-333-4556678",
      },
      branchAccessIds: [dha.id],
    },
    {
      patientCode: "PAT-000004",
      registeredBranchId: dha.id,
      firstName: "Imran",
      lastName: "Sheikh",
      dateOfBirth: new Date("1978-11-30"),
      gender: Gender.MALE,
      phone: "+92-301-7788990",
      email: "imran.sheikh@example.pk",
      address: "House 77, Sector K, DHA Phase 5",
      city: "Lahore",
      bloodGroup: "AB+",
      status: PatientStatus.ACTIVE,
      medicalHistory: {
        allergies: [],
        chronicConditions: ["Type 2 Diabetes (Controlled)"],
        currentMedications: ["Metformin 500mg BID"],
        notes: "Prefer morning appointments after breakfast.",
      },
      dentalHistory: {
        previousTreatments: "Extraction #46 (2023)",
        chiefComplaints: "Implant consultation for missing lower molar",
        oralHygieneNotes: "Moderate plaque buildup",
        smokingStatus: "Former smoker",
      },
      emergencyContact: {
        name: "Sadia Imran",
        relationship: "Spouse",
        phone: "+92-301-7788991",
      },
      branchAccessIds: [dha.id],
    },
    {
      patientCode: "PAT-000005",
      registeredBranchId: islamabad.id,
      firstName: "Hina",
      lastName: "Javed",
      dateOfBirth: new Date("1992-07-04"),
      gender: Gender.FEMALE,
      phone: "+92-345-5123456",
      email: "hina.javed@example.pk",
      address: "House 14, Street 22, Sector F-7/2",
      city: "Islamabad",
      bloodGroup: "O-",
      status: PatientStatus.ACTIVE,
      medicalHistory: {
        allergies: [],
        chronicConditions: [],
        currentMedications: [],
      },
      dentalHistory: {
        previousTreatments: "Teeth whitening (2024)",
        chiefComplaints: "Routine dental exam",
        smokingStatus: "Non-smoker",
      },
      emergencyContact: {
        name: "Javed Iqbal",
        relationship: "Father",
        phone: "+92-345-5123457",
      },
      branchAccessIds: [islamabad.id],
    },
    {
      patientCode: "PAT-000006",
      registeredBranchId: gulberg.id,
      firstName: "Danish",
      lastName: "Rauf",
      dateOfBirth: new Date("1985-01-19"),
      gender: Gender.MALE,
      phone: "+92-302-9911223",
      email: null,
      address: "Cavalry Ground",
      city: "Lahore",
      bloodGroup: "A-",
      status: PatientStatus.INACTIVE,
      medicalHistory: {
        allergies: [],
        chronicConditions: [],
        currentMedications: [],
      },
      dentalHistory: {
        previousTreatments: "Scaling (2023)",
        chiefComplaints: "Relocated abroad",
      },
      emergencyContact: {
        name: "Rauf Khan",
        relationship: "Father",
        phone: "+92-302-9911224",
      },
      branchAccessIds: [gulberg.id],
    },
  ];

  const patientsByCode = new Map<string, string>();
  for (const p of patientsSeed) {
    const patient = await client.patient.upsert({
      where: { organizationId_patientCode: { organizationId: org.id, patientCode: p.patientCode } },
      update: {},
      create: {
        organizationId: org.id,
        patientCode: p.patientCode,
        registeredBranchId: p.registeredBranchId,
        firstName: p.firstName,
        lastName: p.lastName,
        dateOfBirth: p.dateOfBirth,
        gender: p.gender,
        phone: p.phone,
        normalizedPhone: normalizePhone(p.phone),
        email: p.email,
        address: p.address,
        city: p.city,
        bloodGroup: p.bloodGroup,
        status: p.status,
        medicalHistory: p.medicalHistory,
        dentalHistory: p.dentalHistory,
        createdById: adminId,
      },
    });
    patientsByCode.set(patient.patientCode, patient.id);

    const existingContact = await client.patientContact.findFirst({
      where: { patientId: patient.id },
    });
    if (!existingContact) {
      await client.patientContact.create({
        data: {
          patientId: patient.id,
          name: p.emergencyContact.name,
          relationship: p.emergencyContact.relationship,
          phone: p.emergencyContact.phone,
          isEmergency: true,
          isPrimary: true,
        },
      });
    }

    for (const bId of p.branchAccessIds) {
      await client.patientBranchAccess.upsert({
        where: { patientId_branchId: { patientId: patient.id, branchId: bId } },
        update: {},
        create: {
          patientId: patient.id,
          branchId: bId,
          isHomeBranch: bId === p.registeredBranchId,
        },
      });
    }
  }

  // 10. Phase 2 Development Seed: Appointments (Idempotent)
  const existingAppointments = await client.appointment.count({
    where: { organizationId: org.id },
  });

  if (existingAppointments === 0) {
    const pat1 = patientsByCode.get("PAT-000001")!;
    const pat2 = patientsByCode.get("PAT-000002")!;
    const pat3 = patientsByCode.get("PAT-000003")!;
    const pat4 = patientsByCode.get("PAT-000004")!;
    const pat5 = patientsByCode.get("PAT-000005")!;

    const seedAppointments = [
      {
        code: "APT-000001",
        branchId: gulberg.id,
        patientId: pat1,
        doctorId: drHamzaId,
        type: AppointmentTypeCode.ROOT_CANAL,
        status: AppointmentStatus.CONFIRMED,
        start: buildDateAtTime(0, 10, 0),
        duration: 60,
        reason: "Root canal session 1 on upper right molar (#16)",
        notes: "Patient allergic to Penicillin — noted in medical history.",
        isWalkIn: false,
      },
      {
        code: "APT-000002",
        branchId: gulberg.id,
        patientId: pat2,
        doctorId: drHamzaId,
        type: AppointmentTypeCode.CLEANING,
        status: AppointmentStatus.CHECKED_IN,
        start: buildDateAtTime(0, 11, 30),
        duration: 45,
        reason: "Routine annual scaling and polishing",
        notes: "Checked in at reception.",
        isWalkIn: false,
      },
      {
        code: "APT-000003",
        branchId: dha.id,
        patientId: pat3,
        doctorId: drZaraId,
        type: AppointmentTypeCode.FOLLOW_UP,
        status: AppointmentStatus.SCHEDULED,
        start: buildDateAtTime(0, 12, 0),
        duration: 30,
        reason: "Clear aligner tray #4 progress check",
        notes: "Latex allergy — nitrile gloves required.",
        isWalkIn: false,
      },
      {
        code: "APT-000004",
        branchId: dha.id,
        patientId: pat4,
        doctorId: drOmarId,
        type: AppointmentTypeCode.INITIAL_CONSULTATION,
        status: AppointmentStatus.CONFIRMED,
        start: buildDateAtTime(1, 11, 30),
        duration: 30,
        reason: "Dental implant assessment for missing #46",
        notes: "Bring previous OPG X-ray.",
        isWalkIn: false,
      },
      {
        code: "APT-000005",
        branchId: dha.id,
        patientId: pat1, // Cross-branch appointment for Gulberg-registered patient!
        doctorId: drOmarId,
        type: AppointmentTypeCode.DENTAL_EXAMINATION,
        status: AppointmentStatus.SCHEDULED,
        start: buildDateAtTime(2, 15, 0),
        duration: 30,
        reason: "Secondary oral surgery consultation at DHA branch",
        notes: "Cross-branch visit linked to central PAT-000001 record.",
        isWalkIn: false,
      },
      {
        code: "APT-000006",
        branchId: islamabad.id,
        patientId: pat5,
        doctorId: drMahnoorId,
        type: AppointmentTypeCode.DENTAL_EXAMINATION,
        status: AppointmentStatus.SCHEDULED,
        start: buildDateAtTime(0, 14, 30),
        duration: 30,
        reason: "Annual preventive dental exam",
        notes: null,
        isWalkIn: true,
      },
      {
        code: "APT-000007",
        branchId: gulberg.id,
        patientId: pat1,
        doctorId: drHamzaId,
        type: AppointmentTypeCode.INITIAL_CONSULTATION,
        status: AppointmentStatus.COMPLETED,
        start: buildDateAtTime(-3, 10, 0),
        duration: 30,
        reason: "Initial assessment of molar cold sensitivity",
        notes: "Advised RCT for tooth #16.",
        isWalkIn: false,
      },
      {
        code: "APT-000008",
        branchId: gulberg.id,
        patientId: pat2,
        doctorId: drOmarId,
        type: AppointmentTypeCode.FOLLOW_UP,
        status: AppointmentStatus.CANCELLED,
        start: buildDateAtTime(-1, 16, 0),
        duration: 30,
        reason: "Follow-up consultation",
        notes: "Patient requested rescheduling due to travel.",
        cancellationReason: "Patient travelling out of city",
        isWalkIn: false,
      },
    ];

    for (const apt of seedAppointments) {
      const end = new Date(apt.start.getTime() + apt.duration * 60_000);
      const created = await client.appointment.create({
        data: {
          organizationId: org.id,
          appointmentCode: apt.code,
          branchId: apt.branchId,
          patientId: apt.patientId,
          doctorId: apt.doctorId,
          appointmentTypeId: appointmentTypesByCode.get(apt.type) ?? null,
          type: apt.type,
          status: apt.status,
          isWalkIn: apt.isWalkIn,
          scheduledStart: apt.start,
          scheduledEnd: end,
          durationMinutes: apt.duration,
          reason: apt.reason,
          notes: apt.notes,
          cancellationReason: apt.cancellationReason ?? null,
          cancelledAt: apt.status === AppointmentStatus.CANCELLED ? new Date() : null,
          checkedInAt: apt.status === AppointmentStatus.CHECKED_IN ? new Date() : null,
          completedAt: apt.status === AppointmentStatus.COMPLETED ? end : null,
          createdById: adminId,
        },
      });

      await client.appointmentStatusHistory.create({
        data: {
          appointmentId: created.id,
          fromStatus: null,
          toStatus: created.status,
          reason: apt.cancellationReason ?? "Development seed appointment",
          changedById: adminId,
        },
      });
    }
  }

  // 11. Initial Audit Logs (Phase 1 — idempotent)
  const existingAuditCount = await client.auditLog.count({
    where: { organizationId: org.id },
  });

  if (existingAuditCount === 0) {
    await client.auditLog.createMany({
      data: [
        {
          organizationId: org.id,
          branchId: null,
          actorUserId: adminId,
          action: "ORG_INITIALIZED",
          entityType: "Organization",
          entityId: org.id,
          summary: "Initialized DaVinci Dental Clinics organization (PKR, Asia/Karachi, FDI)",
          newValues: { code: "DV-ORG", currency: "PKR", toothNumberingSystem: "FDI" },
        },
        {
          organizationId: org.id,
          branchId: gulberg.id,
          actorUserId: adminId,
          action: "BRANCH_CREATED",
          entityType: "Branch",
          entityId: gulberg.id,
          summary: "Created headquarters branch Gulberg Main Clinic (DV-LHR-01)",
          newValues: { code: "DV-LHR-01", city: "Lahore", isHeadquarters: true },
        },
        {
          organizationId: org.id,
          branchId: dha.id,
          actorUserId: adminId,
          action: "BRANCH_CREATED",
          entityType: "Branch",
          entityId: dha.id,
          summary: "Created branch DHA Phase 6 Clinic (DV-LHR-02)",
          newValues: { code: "DV-LHR-02", city: "Lahore", isHeadquarters: false },
        },
        {
          organizationId: org.id,
          branchId: islamabad.id,
          actorUserId: adminId,
          action: "BRANCH_CREATED",
          entityType: "Branch",
          entityId: islamabad.id,
          summary: "Created branch F-7 Markaz Flagship (DV-ISB-01)",
          newValues: { code: "DV-ISB-01", city: "Islamabad", isHeadquarters: false },
        },
        {
          organizationId: org.id,
          branchId: gulberg.id,
          actorUserId: gulbergAdminId,
          action: "USER_BRANCHES_UPDATED",
          entityType: "User",
          entityId: createdUsers.get("dr.hamza@davincidental.pk")!,
          summary: "Assigned Dr. Hamza Siddiqui to Gulberg Main Clinic (DV-LHR-01)",
          newValues: { branchCode: "DV-LHR-01", role: "DENTIST" },
        },
      ],
    });
  }

  console.log("Seed completed successfully.");
  return { org, branchesByCode, roleByCode, createdUsers, doctorsByCode, patientsByCode };
}

if (require.main === module) {
  seedDatabase()
    .catch((err) => {
      console.error("Error seeding database:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

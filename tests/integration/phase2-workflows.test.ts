import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { loadAuthContextBySessionToken } from "@/lib/permissions-core";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import {
  createPatient,
  deletePatientDocument,
  getPatientById,
  getPatientDocumentStream,
  uploadPatientDocument,
} from "@/modules/patients/service";
import {
  createDoctor,
  createDoctorLeave,
  saveDoctorBranchSchedules,
} from "@/modules/doctors/service";
import {
  createAppointment,
  getAvailableSlots,
  rescheduleAppointment,
  transitionAppointmentStatus,
} from "@/modules/appointments/service";

const createdSessionIds: string[] = [];
const createdPatientIds: string[] = [];
const createdDoctorIds: string[] = [];
const createdAppointmentIds: string[] = [];

const META = { ipAddress: "127.0.0.1", userAgent: "vitest-phase2" };

async function createSessionCtx(email: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const tokenId = `p2-test-${crypto.randomUUID()}`;
  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      tokenId,
      activeBranchId: user.allBranchesAccess ? null : user.defaultBranchId,
      expiresAt: new Date(Date.now() + 3600_000),
    },
  });
  createdSessionIds.push(session.id);
  const ctx = await loadAuthContextBySessionToken(tokenId);
  if (!ctx) throw new Error(`Could not load session for ${email}`);
  return ctx;
}

function getNextMondayDate(weeksAhead = 3): { dateStr: string; makeDate: (h: number, m: number) => Date } {
  const now = new Date();
  const base = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + weeksAhead * 7
  );
  const diffToMonday = (8 - base.getDay()) % 7;
  base.setDate(base.getDate() + diffToMonday);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return {
    dateStr: `${y}-${m}-${d}`,
    makeDate: (hours: number, minutes: number) =>
      new Date(y, base.getMonth(), base.getDate(), hours, minutes, 0, 0),
  };
}

describe("PostgreSQL Integration: Phase 2 Patients, Doctors & Appointments", () => {
  let gulbergId: string;
  let dhaId: string;
  let superAdminCtx: Awaited<ReturnType<typeof createSessionCtx>>;
  let gulbergAdminCtx: Awaited<ReturnType<typeof createSessionCtx>>;
  let dhaReceptionCtx: Awaited<ReturnType<typeof createSessionCtx>>;

  beforeAll(async () => {
    const gulberg = await prisma.branch.findFirstOrThrow({
      where: { code: "DV-LHR-01" },
    });
    const dha = await prisma.branch.findFirstOrThrow({
      where: { code: "DV-LHR-02" },
    });
    gulbergId = gulberg.id;
    dhaId = dha.id;

    superAdminCtx = await createSessionCtx("admin@davincidental.pk");
    gulbergAdminCtx = await createSessionCtx("gulberg.admin@davincidental.pk");
    dhaReceptionCtx = await createSessionCtx("reception.dha@davincidental.pk");
  });

  afterAll(async () => {
    if (createdAppointmentIds.length > 0) {
      await prisma.appointment.deleteMany({
        where: { id: { in: createdAppointmentIds } },
      });
    }
    if (createdDoctorIds.length > 0) {
      await prisma.doctor.deleteMany({
        where: { id: { in: createdDoctorIds } },
      });
    }
    if (createdPatientIds.length > 0) {
      await prisma.patient.deleteMany({
        where: { id: { in: createdPatientIds } },
      });
    }
    if (createdSessionIds.length > 0) {
      await prisma.userSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
    await prisma.$disconnect();
  });

  it("registers unique patients, blocks exact duplicates, shares across branches, and secures private documents", async () => {
    const uniqueDigits = String(Date.now()).slice(-7);
    const phone = `+92-300-${uniqueDigits}`;

    // 1. Register patient at Gulberg HQ
    const patient = await createPatient(
      gulbergAdminCtx,
      {
        firstName: "Areeba",
        lastName: "Tester",
        dateOfBirth: "1994-06-12",
        gender: "FEMALE",
        phone,
        email: `areeba.${uniqueDigits}@example.pk`,
        registeredBranchId: gulbergId,
        status: "ACTIVE",
        allowPossibleDuplicate: false,
      },
      META
    );
    createdPatientIds.push(patient.id);
    expect(patient.patientCode).toMatch(/^PAT-\d{6}$/);

    // 2. Exact duplicate registration from DHA branch MUST be rejected
    await expect(
      createPatient(
        dhaReceptionCtx,
        {
          firstName: "Areeba",
          lastName: "Tester",
          dateOfBirth: "1994-06-12",
          gender: "FEMALE",
          phone,
          registeredBranchId: dhaId,
          status: "ACTIVE",
          allowPossibleDuplicate: true, // Even with override, exact duplicate is blocked!
        },
        META
      )
    ).rejects.toThrow(ConflictError);

    // 3. Unauthorized branch registration MUST be rejected
    await expect(
      createPatient(
        gulbergAdminCtx,
        {
          firstName: "Blocked",
          lastName: "CrossBranch",
          dateOfBirth: "1990-01-01",
          gender: "MALE",
          phone: `+92-311-${uniqueDigits}`,
          registeredBranchId: dhaId,
          status: "ACTIVE",
          allowPossibleDuplicate: false,
        },
        META
      )
    ).rejects.toThrow(ForbiddenError);

    // 4. DHA receptionist CAN retrieve the centralized patient without duplicating
    const fetchedByDha = await getPatientById(dhaReceptionCtx, patient.id);
    expect(fetchedByDha.patientCode).toBe(patient.patientCode);
    expect(fetchedByDha.registeredBranch.id).toBe(gulbergId);

    // 5. Private document upload, authorized stream read, unauthorized branch block, and cleanup
    const pdfPayload = Buffer.from("%PDF-1.4\n%DaVinci Test X-Ray\n", "utf8");
    const doc = await uploadPatientDocument(
      gulbergAdminCtx,
      {
        patientId: patient.id,
        branchId: gulbergId,
        title: "Test Periapical X-Ray",
        category: "XRAY",
        fileName: "tooth16.pdf",
        mimeType: "application/pdf",
        buffer: pdfPayload,
      },
      META
    );

    const streamRes = await getPatientDocumentStream(
      gulbergAdminCtx,
      patient.id,
      doc.id
    );
    expect(streamRes.buffer.equals(pdfPayload)).toBe(true);

    // DHA receptionist cannot download a Gulberg-branch document directly
    await expect(
      getPatientDocumentStream(dhaReceptionCtx, patient.id, doc.id)
    ).rejects.toThrow(ForbiddenError);

    await deletePatientDocument(gulbergAdminCtx, patient.id, doc.id, META);
  });

  it("supports multi-branch doctors, branch-specific schedules/leaves, prevents concurrent double-booking, and validates transitions", async () => {
    const suffix = String(Date.now()).slice(-6);

    // 1. Create multi-branch doctor with different consultation fees per branch
    const doctor = await createDoctor(
      superAdminCtx,
      {
        firstName: "Asad",
        lastName: `Clinic${suffix}`,
        email: `dr.asad.${suffix}@davincidental.pk`,
        phone: `+92-322-9${suffix}`,
        qualifications: "BDS, FCPS",
        specialization: "Prosthodontics",
        defaultConsultationFee: 3000,
        status: "ACTIVE",
        branches: [
          {
            branchId: gulbergId,
            consultationFee: 3500,
            slotDurationMinutes: 30,
            isPrimary: true,
            isActive: true,
          },
          {
            branchId: dhaId,
            consultationFee: 4500,
            slotDurationMinutes: 30,
            isPrimary: false,
            isActive: true,
          },
        ],
      },
      META
    );
    createdDoctorIds.push(doctor.id);
    expect(doctor.doctorCode).toMatch(/^DOC-\d{4}$/);

    // 2. Branch-specific schedules: Monday working at Gulberg (09:00-17:00, break 13:00-14:00), OFF at DHA on Monday
    await saveDoctorBranchSchedules(
      superAdminCtx,
      doctor.id,
      {
        branchId: gulbergId,
        days: [
          {
            dayOfWeek: 1,
            isWorking: true,
            startTime: "09:00",
            endTime: "17:00",
            breakStartTime: "13:00",
            breakEndTime: "14:00",
            slotDurationMinutes: 30,
          },
          {
            dayOfWeek: 2,
            isWorking: true,
            startTime: "09:00",
            endTime: "17:00",
            breakStartTime: "13:00",
            breakEndTime: "14:00",
            slotDurationMinutes: 30,
          },
        ],
      },
      META
    );

    await saveDoctorBranchSchedules(
      superAdminCtx,
      doctor.id,
      {
        branchId: dhaId,
        days: [
          {
            dayOfWeek: 1,
            isWorking: false,
            startTime: "09:00",
            endTime: "17:00",
            slotDurationMinutes: 30,
          },
        ],
      },
      META
    );

    // Gulberg Branch Admin CANNOT modify doctor's DHA schedule
    await expect(
      saveDoctorBranchSchedules(
        gulbergAdminCtx,
        doctor.id,
        {
          branchId: dhaId,
          days: [
            {
              dayOfWeek: 1,
              isWorking: true,
              startTime: "09:00",
              endTime: "17:00",
              slotDurationMinutes: 30,
            },
          ],
        },
        META
      )
    ).rejects.toThrow(ForbiddenError);

    // Create 5 distinct patients for concurrent booking stress test
    const testPatients = [];
    for (let i = 0; i < 5; i++) {
      const p = await createPatient(
        superAdminCtx,
        {
          firstName: `Race${i}`,
          lastName: `Patient${suffix}`,
          dateOfBirth: `199${i}-03-10`,
          gender: "MALE",
          phone: `+92-340-${i}${suffix}`,
          registeredBranchId: gulbergId,
          status: "ACTIVE",
          allowPossibleDuplicate: false,
        },
        META
      );
      createdPatientIds.push(p.id);
      testPatients.push(p);
    }

    const monday = getNextMondayDate(4);
    const slot10am = monday.makeDate(10, 0);

    // 3. Booking on DHA on Monday (doctor off-duty there) MUST fail
    await expect(
      createAppointment(
        superAdminCtx,
        {
          branchId: dhaId,
          patientId: testPatients[0].id,
          doctorId: doctor.id,
          type: "INITIAL_CONSULTATION",
          scheduledStart: slot10am.toISOString(),
          durationMinutes: 30,
          isWalkIn: false,
        },
        META
      )
    ).rejects.toThrow(ValidationError);

    // 4. CONCURRENT DOUBLE-BOOKING TEST: 5 simultaneous requests for the exact same doctor & 10:00 AM slot!
    const concurrentResults = await Promise.allSettled(
      testPatients.map((p) =>
        createAppointment(
          superAdminCtx,
          {
            branchId: gulbergId,
            patientId: p.id,
            doctorId: doctor.id,
            type: "INITIAL_CONSULTATION",
            scheduledStart: slot10am.toISOString(),
            durationMinutes: 30,
            isWalkIn: false,
            reason: "Concurrent race test",
          },
          META
        )
      )
    );

    const succeeded = concurrentResults.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof createAppointment>>> =>
        r.status === "fulfilled"
    );
    const rejected = concurrentResults.filter((r) => r.status === "rejected");

    expect(succeeded.length).toBe(1);
    expect(rejected.length).toBe(4);
    for (const r of rejected) {
      expect(r.status === "rejected" && r.reason).toBeInstanceOf(ConflictError);
    }

    const winningApt = succeeded[0].value;
    createdAppointmentIds.push(winningApt.id);

    // Verify slot API shows 10:00 as BOOKED and 13:00 as BREAK
    const slotView = await getAvailableSlots(superAdminCtx, {
      doctorId: doctor.id,
      branchId: gulbergId,
      date: monday.dateStr,
      durationMinutes: 30,
    });
    expect(slotView.slots.find((s) => s.startTime === "10:00")?.status).toBe("BOOKED");
    expect(slotView.slots.find((s) => s.startTime === "13:00")?.status).toBe("BREAK");
    expect(slotView.slots.find((s) => s.startTime === "11:00")?.status).toBe("AVAILABLE");

    // 5. Reschedule to 11:00 AM succeeds
    const slot11am = monday.makeDate(11, 0);
    const rescheduled = await rescheduleAppointment(
      superAdminCtx,
      winningApt.id,
      {
        scheduledStart: slot11am.toISOString(),
        reason: "Patient requested 11 AM",
      },
      META
    );
    expect(new Date(rescheduled.scheduledStart).getHours()).toBe(11);

    // 6. Unauthorized branch cannot transition or reschedule a Gulberg appointment
    await expect(
      transitionAppointmentStatus(
        dhaReceptionCtx,
        winningApt.id,
        { status: "CONFIRMED" },
        META
      )
    ).rejects.toThrow(ForbiddenError);

    // 7. Status transition validation
    await expect(
      transitionAppointmentStatus(
        gulbergAdminCtx,
        winningApt.id,
        { status: "COMPLETED" }, // Invalid jump from SCHEDULED
        META
      )
    ).rejects.toThrow(ValidationError);

    await transitionAppointmentStatus(
      gulbergAdminCtx,
      winningApt.id,
      { status: "CONFIRMED" },
      META
    );
    await transitionAppointmentStatus(
      gulbergAdminCtx,
      winningApt.id,
      { status: "CANCELLED", cancellationReason: "Patient cancelled due to travel" },
      META
    );

    // Cancelled appointment cannot transition again
    await expect(
      transitionAppointmentStatus(
        gulbergAdminCtx,
        winningApt.id,
        { status: "CHECKED_IN" },
        META
      )
    ).rejects.toThrow(ValidationError);

    // 8. Leave blocks booking
    const leaveDay = getNextMondayDate(5);
    await createDoctorLeave(
      superAdminCtx,
      doctor.id,
      {
        branchId: gulbergId,
        startDate: leaveDay.dateStr,
        endDate: leaveDay.dateStr,
        leaveType: "CONFERENCE",
        reason: "Dental summit",
      },
      META
    );

    await expect(
      createAppointment(
        superAdminCtx,
        {
          branchId: gulbergId,
          patientId: testPatients[0].id,
          doctorId: doctor.id,
          type: "FOLLOW_UP",
          scheduledStart: leaveDay.makeDate(10, 0).toISOString(),
          durationMinutes: 30,
          isWalkIn: false,
        },
        META
      )
    ).rejects.toThrow(ConflictError);
  });
});

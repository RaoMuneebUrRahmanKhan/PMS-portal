import { describe, expect, it } from "vitest";
import {
  evaluateDuplicateCandidate,
  normalizePhoneNumber,
} from "@/modules/patients/duplicate-detection";
import {
  canTransitionAppointmentStatus,
  validateStatusTransition,
} from "@/modules/appointments/status-machine";
import {
  buildLocalDateTime,
  generateDayTimeSlots,
} from "@/modules/appointments/slots";
import { ValidationError } from "@/lib/errors";

describe("Phase 2 Unit: Duplicate Patient Detection", () => {
  const existing = {
    id: "pat_1",
    patientCode: "PAT-000001",
    firstName: "Salman",
    lastName: "Ahmed",
    dateOfBirth: new Date("1989-04-15"),
    phone: "+92-300-4112233",
    normalizedPhone: "923004112233",
    email: "salman@example.pk",
    status: "ACTIVE",
    registeredBranch: { id: "br_1", code: "DV-LHR-01", name: "Gulberg HQ" },
  };

  it("normalizes phone formatting and flags exact duplicate (same name + DOB + phone)", () => {
    expect(normalizePhoneNumber("+92 (300) 411-2233")).toBe("923004112233");

    const match = evaluateDuplicateCandidate(
      {
        firstName: "salman",
        lastName: "AHMED",
        dateOfBirth: "1989-04-15",
        phone: "92 300 4112233",
      },
      existing
    );

    expect(match).not.toBeNull();
    expect(match?.severity).toBe("EXACT");
    expect(match?.matchedRules).toContain("EXACT_PHONE");
    expect(match?.matchedRules).toContain("EXACT_NAME_AND_DOB");
  });

  it("flags shared phone with different name as POSSIBLE and respects rule toggles", () => {
    const possible = evaluateDuplicateCandidate(
      {
        firstName: "Nadia",
        lastName: "Ahmed",
        dateOfBirth: "1992-01-01",
        phone: "+92-300-4112233",
      },
      existing
    );
    expect(possible?.severity).toBe("POSSIBLE");

    const disabled = evaluateDuplicateCandidate(
      {
        firstName: "Nadia",
        lastName: "Ahmed",
        dateOfBirth: "1992-01-01",
        phone: "+92-300-4112233",
      },
      existing,
      {
        matchByPhone: false,
        matchByNameAndDob: true,
        matchByEmail: true,
        matchByNameAndPartialPhone: true,
      }
    );
    expect(disabled).toBeNull();
  });
});

describe("Phase 2 Unit: Appointment Status Machine", () => {
  it("allows valid clinical progression and rejects invalid jumps", () => {
    expect(canTransitionAppointmentStatus("SCHEDULED", "CONFIRMED")).toBe(true);
    expect(canTransitionAppointmentStatus("CONFIRMED", "CHECKED_IN")).toBe(true);
    expect(canTransitionAppointmentStatus("CHECKED_IN", "IN_CONSULTATION")).toBe(true);
    expect(canTransitionAppointmentStatus("IN_CONSULTATION", "COMPLETED")).toBe(true);

    // Invalid jump: cannot complete without consultation
    expect(canTransitionAppointmentStatus("SCHEDULED", "COMPLETED")).toBe(false);
    // Terminal statuses cannot transition
    expect(canTransitionAppointmentStatus("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransitionAppointmentStatus("CANCELLED", "SCHEDULED")).toBe(false);
  });

  it("requires cancellation reason when cancelling", () => {
    expect(() => validateStatusTransition("SCHEDULED", "CANCELLED", "")).toThrow(
      ValidationError
    );
    expect(() =>
      validateStatusTransition("SCHEDULED", "CANCELLED", "Patient rescheduled")
    ).not.toThrow();
  });
});

describe("Phase 2 Unit: Doctor Time Slot Generator", () => {
  it("marks break windows, booked slots, and leave blocks accurately", () => {
    const dateStr = "2026-12-14"; // Monday
    const bookedStart = buildLocalDateTime(dateStr, 10 * 60);
    const bookedEnd = buildLocalDateTime(dateStr, 10 * 60 + 30);

    const slots = generateDayTimeSlots({
      dateStr,
      schedule: {
        isWorking: true,
        startTime: "09:00",
        endTime: "14:00",
        breakStartTime: "12:00",
        breakEndTime: "13:00",
        slotDurationMinutes: 30,
      },
      durationMinutes: 30,
      occupied: [{ id: "apt_1", start: bookedStart, end: bookedEnd }],
      isOnLeave: false,
    });

    const slot0930 = slots.find((s) => s.startTime === "09:30");
    const slot1000 = slots.find((s) => s.startTime === "10:00");
    const slot1200 = slots.find((s) => s.startTime === "12:00");
    const slot1300 = slots.find((s) => s.startTime === "13:00");

    expect(slot0930?.status).toBe("AVAILABLE");
    expect(slot1000?.status).toBe("BOOKED");
    expect(slot1200?.status).toBe("BREAK");
    expect(slot1300?.status).toBe("AVAILABLE");

    const leaveSlots = generateDayTimeSlots({
      dateStr,
      schedule: {
        isWorking: true,
        startTime: "09:00",
        endTime: "11:00",
        slotDurationMinutes: 30,
      },
      occupied: [],
      isOnLeave: true,
    });
    expect(leaveSlots.every((s) => s.status === "ON_LEAVE")).toBe(true);
  });
});

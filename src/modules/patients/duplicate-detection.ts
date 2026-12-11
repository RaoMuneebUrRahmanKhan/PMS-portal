export interface DuplicateDetectionRules {
  matchByPhone: boolean;
  matchByNameAndDob: boolean;
  matchByEmail: boolean;
  matchByNameAndPartialPhone: boolean;
}

export const DEFAULT_DUPLICATE_RULES: DuplicateDetectionRules = {
  matchByPhone: true,
  matchByNameAndDob: true,
  matchByEmail: true,
  matchByNameAndPartialPhone: true,
};

export interface PatientIdentityProbe {
  firstName?: string;
  lastName?: string;
  dateOfBirth?: Date | string | null;
  phone?: string;
  email?: string | null;
}

export interface PatientCandidateRecord {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  phone: string;
  normalizedPhone: string;
  email: string | null;
  status: string;
  registeredBranch: { id: string; code: string; name: string };
}

export interface DuplicateMatchResult {
  patient: PatientCandidateRecord;
  score: number;
  severity: "EXACT" | "POSSIBLE";
  matchedRules: string[];
}

export function normalizePhoneNumber(phone: string): string {
  return phone.replace(/\D/g, "");
}

function normalizeName(str?: string | null): string {
  return (str ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function toIsoDateKey(d?: Date | string | null): string | null {
  if (!d) return null;
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function evaluateDuplicateCandidate(
  probe: PatientIdentityProbe,
  candidate: PatientCandidateRecord,
  rules: DuplicateDetectionRules = DEFAULT_DUPLICATE_RULES
): DuplicateMatchResult | null {
  const matchedRules: string[] = [];
  let score = 0;

  const probePhone = normalizePhoneNumber(probe.phone ?? "");
  const candPhone = candidate.normalizedPhone || normalizePhoneNumber(candidate.phone);
  const probeFirst = normalizeName(probe.firstName);
  const probeLast = normalizeName(probe.lastName);
  const candFirst = normalizeName(candidate.firstName);
  const candLast = normalizeName(candidate.lastName);
  const fullNameExact =
    Boolean(probeFirst && probeLast) &&
    probeFirst === candFirst &&
    probeLast === candLast;

  const probeDob = toIsoDateKey(probe.dateOfBirth);
  const candDob = toIsoDateKey(candidate.dateOfBirth);
  const dobExact = Boolean(probeDob && candDob && probeDob === candDob);

  if (rules.matchByPhone && probePhone.length >= 7 && probePhone === candPhone) {
    score += 60;
    matchedRules.push("EXACT_PHONE");
  }

  if (rules.matchByNameAndDob && fullNameExact && dobExact) {
    score += 70;
    matchedRules.push("EXACT_NAME_AND_DOB");
  }

  const probeEmail = (probe.email ?? "").trim().toLowerCase();
  const candEmail = (candidate.email ?? "").trim().toLowerCase();
  if (rules.matchByEmail && probeEmail && candEmail && probeEmail === candEmail) {
    score += 45;
    matchedRules.push("EXACT_EMAIL");
  }

  if (
    rules.matchByNameAndPartialPhone &&
    fullNameExact &&
    probePhone.length >= 7 &&
    candPhone.length >= 7 &&
    !matchedRules.includes("EXACT_PHONE") &&
    probePhone.slice(-7) === candPhone.slice(-7)
  ) {
    score += 45;
    matchedRules.push("NAME_AND_PARTIAL_PHONE");
  }

  if (score < 40) return null;

  // Exact duplicate: both Name+DOB AND Phone match, or score >= 100
  const severity: "EXACT" | "POSSIBLE" = score >= 100 ? "EXACT" : "POSSIBLE";

  return {
    patient: candidate,
    score,
    severity,
    matchedRules,
  };
}

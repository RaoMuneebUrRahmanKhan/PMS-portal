import type { DocumentCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nextSequenceCode, recordAuditLog, type RequestMeta } from "@/lib/audit";
import {
  assertBranchAccess,
  canAccessBranch,
  type AuthContext,
} from "@/lib/permissions-core";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  deletePrivateFile,
  readPrivateFile,
  savePrivatePatientDocument,
} from "@/lib/storage";
import {
  DEFAULT_DUPLICATE_RULES,
  evaluateDuplicateCandidate,
  normalizePhoneNumber,
  type DuplicateDetectionRules,
  type DuplicateMatchResult,
  type PatientIdentityProbe,
} from "./duplicate-detection";
import type { CreatePatientInput, UpdatePatientInput } from "./schemas";

export interface PatientListFilters {
  search?: string;
  status?: "ALL" | "ACTIVE" | "INACTIVE";
  gender?: "ALL" | "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";
  branchId?: string;
  scope?: "ORGANIZATION" | "ACTIVE_BRANCH";
  registeredFrom?: string;
  registeredTo?: string;
  page?: number;
  pageSize?: number;
}

export async function findDuplicatePatients(
  organizationId: string,
  probe: PatientIdentityProbe,
  options?: {
    excludePatientId?: string;
    rules?: Partial<DuplicateDetectionRules>;
  }
): Promise<DuplicateMatchResult[]> {
  const rules: DuplicateDetectionRules = {
    ...DEFAULT_DUPLICATE_RULES,
    ...(options?.rules ?? {}),
  };

  const normalizedPhone = normalizePhoneNumber(probe.phone ?? "");
  const last7 = normalizedPhone.length >= 7 ? normalizedPhone.slice(-7) : "";
  const firstName = (probe.firstName ?? "").trim();
  const lastName = (probe.lastName ?? "").trim();
  const email = (probe.email ?? "").trim().toLowerCase();

  const orClauses: Prisma.PatientWhereInput[] = [];
  if (normalizedPhone.length >= 7) {
    orClauses.push({ normalizedPhone });
  }
  if (last7) {
    orClauses.push({ normalizedPhone: { endsWith: last7 } });
  }
  if (firstName && lastName) {
    orClauses.push({
      AND: [
        { firstName: { equals: firstName, mode: "insensitive" } },
        { lastName: { equals: lastName, mode: "insensitive" } },
      ],
    });
  }
  if (email) {
    orClauses.push({ email: { equals: email, mode: "insensitive" } });
  }

  if (orClauses.length === 0) return [];

  const candidates = await prisma.patient.findMany({
    where: {
      organizationId,
      ...(options?.excludePatientId
        ? { id: { not: options.excludePatientId } }
        : {}),
      OR: orClauses,
    },
    select: {
      id: true,
      patientCode: true,
      firstName: true,
      lastName: true,
      dateOfBirth: true,
      phone: true,
      normalizedPhone: true,
      email: true,
      status: true,
      registeredBranch: { select: { id: true, code: true, name: true } },
    },
    take: 25,
  });

  const matches: DuplicateMatchResult[] = [];
  for (const cand of candidates) {
    const result = evaluateDuplicateCandidate(probe, cand, rules);
    if (result) matches.push(result);
  }

  return matches.sort((a, b) => b.score - a.score);
}

export async function listPatients(
  ctx: AuthContext,
  filters: PatientListFilters = {}
) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(5, filters.pageSize ?? 15));

  const where: Prisma.PatientWhereInput = {
    organizationId: ctx.organizationId,
  };

  // Explicit branch filter strictly enforces branch authorization
  if (filters.branchId && filters.branchId !== "ALL") {
    await assertBranchAccess(ctx, filters.branchId);
    where.OR = [
      { registeredBranchId: filters.branchId },
      { branchAccess: { some: { branchId: filters.branchId } } },
    ];
  } else if (filters.scope === "ACTIVE_BRANCH" && ctx.activeBranchId) {
    where.OR = [
      { registeredBranchId: ctx.activeBranchId },
      { branchAccess: { some: { branchId: ctx.activeBranchId } } },
    ];
  }

  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status;
  }

  if (filters.gender && filters.gender !== "ALL") {
    where.gender = filters.gender;
  }

  if (filters.registeredFrom || filters.registeredTo) {
    where.registeredAt = {};
    if (filters.registeredFrom) {
      where.registeredAt.gte = new Date(filters.registeredFrom);
    }
    if (filters.registeredTo) {
      const end = new Date(filters.registeredTo);
      end.setHours(23, 59, 59, 999);
      where.registeredAt.lte = end;
    }
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim();
    const digits = normalizePhoneNumber(q);
    const searchOr: Prisma.PatientWhereInput[] = [
      { patientCode: { contains: q, mode: "insensitive" } },
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
    if (digits.length >= 4) {
      searchOr.push({ normalizedPhone: { contains: digits } });
    }
    // Combine safely with any existing branch OR
    if (where.OR) {
      where.AND = [{ OR: where.OR }, { OR: searchOr }];
      delete where.OR;
    } else {
      where.OR = searchOr;
    }
  }

  const [total, items] = await Promise.all([
    prisma.patient.count({ where }),
    prisma.patient.findMany({
      where,
      include: {
        registeredBranch: { select: { id: true, code: true, name: true, city: true } },
        branchAccess: {
          include: { branch: { select: { id: true, code: true, name: true } } },
          orderBy: { lastVisitAt: "desc" },
        },
        _count: {
          select: { appointments: true, documents: true },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: items.map((p) => ({
      id: p.id,
      patientCode: p.patientCode,
      firstName: p.firstName,
      lastName: p.lastName,
      fullName: `${p.firstName} ${p.lastName}`,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      phone: p.phone,
      email: p.email,
      city: p.city,
      status: p.status,
      registeredAt: p.registeredAt,
      registeredBranch: p.registeredBranch,
      visitedBranches: p.branchAccess.map((ba) => ({
        id: ba.branch.id,
        code: ba.branch.code,
        name: ba.branch.name,
        isHomeBranch: ba.isHomeBranch,
        lastVisitAt: ba.lastVisitAt,
      })),
      appointmentsCount: p._count.appointments,
      documentsCount: p._count.documents,
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPatientById(ctx: AuthContext, patientId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: ctx.organizationId },
    include: {
      registeredBranch: {
        select: { id: true, code: true, name: true, city: true },
      },
      contacts: {
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      },
      branchAccess: {
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
        },
        orderBy: { lastVisitAt: "desc" },
      },
      documents: {
        include: {
          branch: { select: { id: true, code: true, name: true } },
          uploadedBy: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
        },
        orderBy: { createdAt: "desc" },
      },
      appointments: {
        include: {
          branch: { select: { id: true, code: true, name: true } },
          doctor: {
            select: {
              id: true,
              doctorCode: true,
              firstName: true,
              lastName: true,
              specialization: true,
            },
          },
        },
        orderBy: { scheduledStart: "desc" },
        take: 100,
      },
    },
  });

  if (!patient) {
    throw new NotFoundError("Patient record not found.");
  }

  return {
    ...patient,
    fullName: `${patient.firstName} ${patient.lastName}`,
    // Mark which branch documents/appointments belong to branches the user is authorized for
    documents: patient.documents.map((doc) => ({
      ...doc,
      canDownload: canAccessBranch(ctx, doc.branchId),
    })),
    appointments: patient.appointments.map((apt) => ({
      ...apt,
      isAuthorizedBranch: canAccessBranch(ctx, apt.branchId),
    })),
  };
}

export async function createPatient(
  ctx: AuthContext,
  input: CreatePatientInput,
  meta: RequestMeta
) {
  await assertBranchAccess(ctx, input.registeredBranchId);

  const normalizedPhone = normalizePhoneNumber(input.phone);
  if (normalizedPhone.length < 7) {
    throw new ValidationError("Phone number must contain at least 7 digits.");
  }

  // Server-side duplicate detection across the entire organization
  const duplicates = await findDuplicatePatients(ctx.organizationId, {
    firstName: input.firstName,
    lastName: input.lastName,
    dateOfBirth: input.dateOfBirth,
    phone: input.phone,
    email: input.email,
  });

  const exactDuplicate = duplicates.find((d) => d.severity === "EXACT");
  if (exactDuplicate) {
    throw new ConflictError(
      `Duplicate patient detected: ${exactDuplicate.patient.firstName} ${exactDuplicate.patient.lastName} (${exactDuplicate.patient.patientCode}) already exists at ${exactDuplicate.patient.registeredBranch.name}. Open the existing centralized patient record instead of creating a duplicate.`
    );
  }

  if (duplicates.length > 0 && !input.allowPossibleDuplicate) {
    throw new ConflictError(
      `Possible duplicate patient found (${duplicates[0].patient.patientCode} — ${duplicates[0].patient.firstName} ${duplicates[0].patient.lastName}). Review the existing patient record or confirm creation if this is a different individual.`
    );
  }

  return prisma.$transaction(async (tx) => {
    const patientCode = await nextSequenceCode(
      ctx.organizationId,
      "PATIENT",
      "PAT",
      6,
      tx
    );

    const created = await tx.patient.create({
      data: {
        organizationId: ctx.organizationId,
        patientCode,
        registeredBranchId: input.registeredBranchId,
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfBirth: new Date(input.dateOfBirth),
        gender: input.gender,
        phone: input.phone,
        normalizedPhone,
        email: input.email ? input.email.toLowerCase() : null,
        address: input.address || null,
        city: input.city || null,
        bloodGroup: input.bloodGroup || null,
        status: input.status,
        notes: input.notes || null,
        medicalHistory: input.medicalHistory ?? {
          allergies: [],
          chronicConditions: [],
          currentMedications: [],
        },
        dentalHistory: input.dentalHistory ?? {},
        createdById: ctx.userId,
      },
    });

    await tx.patientBranchAccess.create({
      data: {
        patientId: created.id,
        branchId: input.registeredBranchId,
        isHomeBranch: true,
      },
    });

    if (input.emergencyContact) {
      await tx.patientContact.create({
        data: {
          patientId: created.id,
          name: input.emergencyContact.name,
          relationship: input.emergencyContact.relationship,
          phone: input.emergencyContact.phone,
          email: input.emergencyContact.email || null,
          isEmergency: input.emergencyContact.isEmergency,
          isPrimary: input.emergencyContact.isPrimary,
          notes: input.emergencyContact.notes || null,
        },
      });
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: input.registeredBranchId,
        actorUserId: ctx.userId,
        action: "PATIENT_REGISTERED",
        entityType: "Patient",
        entityId: created.id,
        summary: `Registered patient ${created.firstName} ${created.lastName} (${patientCode})`,
        newValues: {
          patientCode,
          firstName: created.firstName,
          lastName: created.lastName,
          phone: created.phone,
          registeredBranchId: created.registeredBranchId,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return created;
  });
}

export async function updatePatient(
  ctx: AuthContext,
  patientId: string,
  input: UpdatePatientInput,
  meta: RequestMeta
) {
  const existing = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: ctx.organizationId },
    include: { contacts: { orderBy: { isPrimary: "desc" } } },
  });
  if (!existing) {
    throw new NotFoundError("Patient record not found.");
  }

  const normalizedPhone = input.phone
    ? normalizePhoneNumber(input.phone)
    : existing.normalizedPhone;

  // Prevent updating into an exact duplicate of another patient
  if (input.phone || input.firstName || input.lastName || input.dateOfBirth) {
    const duplicates = await findDuplicatePatients(
      ctx.organizationId,
      {
        firstName: input.firstName ?? existing.firstName,
        lastName: input.lastName ?? existing.lastName,
        dateOfBirth: input.dateOfBirth ?? existing.dateOfBirth,
        phone: input.phone ?? existing.phone,
        email: input.email ?? existing.email,
      },
      { excludePatientId: patientId }
    );
    const exact = duplicates.find((d) => d.severity === "EXACT");
    if (exact) {
      throw new ConflictError(
        `Update conflicts with existing patient ${exact.patient.patientCode} (${exact.patient.firstName} ${exact.patient.lastName}).`
      );
    }
  }

  const auditBranchId = ctx.activeBranchId ?? existing.registeredBranchId;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.patient.update({
      where: { id: patientId },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.dateOfBirth !== undefined
          ? { dateOfBirth: new Date(input.dateOfBirth) }
          : {}),
        ...(input.gender !== undefined ? { gender: input.gender } : {}),
        ...(input.phone !== undefined
          ? { phone: input.phone, normalizedPhone }
          : {}),
        ...(input.email !== undefined
          ? { email: input.email ? input.email.toLowerCase() : null }
          : {}),
        ...(input.address !== undefined ? { address: input.address || null } : {}),
        ...(input.city !== undefined ? { city: input.city || null } : {}),
        ...(input.bloodGroup !== undefined
          ? { bloodGroup: input.bloodGroup || null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        ...(input.medicalHistory !== undefined
          ? { medicalHistory: input.medicalHistory }
          : {}),
        ...(input.dentalHistory !== undefined
          ? { dentalHistory: input.dentalHistory }
          : {}),
      },
    });

    if (input.emergencyContact) {
      const primaryContact = existing.contacts[0];
      if (primaryContact) {
        await tx.patientContact.update({
          where: { id: primaryContact.id },
          data: {
            name: input.emergencyContact.name,
            relationship: input.emergencyContact.relationship,
            phone: input.emergencyContact.phone,
            email: input.emergencyContact.email || null,
            notes: input.emergencyContact.notes || null,
          },
        });
      } else {
        await tx.patientContact.create({
          data: {
            patientId,
            name: input.emergencyContact.name,
            relationship: input.emergencyContact.relationship,
            phone: input.emergencyContact.phone,
            email: input.emergencyContact.email || null,
            isEmergency: true,
            isPrimary: true,
            notes: input.emergencyContact.notes || null,
          },
        });
      }
    }

    // Record cross-branch touchpoint if updated from an authorized branch
    if (ctx.activeBranchId && canAccessBranch(ctx, ctx.activeBranchId)) {
      await tx.patientBranchAccess.upsert({
        where: {
          patientId_branchId: { patientId, branchId: ctx.activeBranchId },
        },
        update: { lastVisitAt: new Date() },
        create: {
          patientId,
          branchId: ctx.activeBranchId,
          isHomeBranch: false,
        },
      });
    }

    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: auditBranchId,
        actorUserId: ctx.userId,
        action:
          input.status && input.status !== existing.status
            ? "PATIENT_STATUS_CHANGED"
            : "PATIENT_UPDATED",
        entityType: "Patient",
        entityId: patientId,
        summary: `Updated patient record ${updated.firstName} ${updated.lastName} (${updated.patientCode})`,
        previousValues: {
          firstName: existing.firstName,
          lastName: existing.lastName,
          phone: existing.phone,
          status: existing.status,
        },
        newValues: {
          firstName: updated.firstName,
          lastName: updated.lastName,
          phone: updated.phone,
          status: updated.status,
          medicalHistoryUpdated: Boolean(input.medicalHistory),
          dentalHistoryUpdated: Boolean(input.dentalHistory),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );

    return updated;
  });
}

export async function uploadPatientDocument(
  ctx: AuthContext,
  params: {
    patientId: string;
    branchId: string;
    title: string;
    category: DocumentCategory;
    notes?: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  },
  meta: RequestMeta
) {
  await assertBranchAccess(ctx, params.branchId);

  const patient = await prisma.patient.findFirst({
    where: { id: params.patientId, organizationId: ctx.organizationId },
    select: { id: true, patientCode: true, firstName: true, lastName: true },
  });
  if (!patient) {
    throw new NotFoundError("Patient record not found.");
  }

  const { storedKey, sanitizedName } = await savePrivatePatientDocument({
    organizationId: ctx.organizationId,
    patientId: patient.id,
    originalName: params.fileName,
    mimeType: params.mimeType,
    buffer: params.buffer,
  });

  try {
    return await prisma.$transaction(async (tx) => {
      const doc = await tx.patientDocument.create({
        data: {
          organizationId: ctx.organizationId,
          patientId: patient.id,
          branchId: params.branchId,
          uploadedById: ctx.userId,
          title: params.title,
          category: params.category,
          fileName: sanitizedName,
          storedKey,
          mimeType: params.mimeType,
          fileSizeBytes: params.buffer.byteLength,
          notes: params.notes || null,
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          uploadedBy: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
        },
      });

      await tx.patientBranchAccess.upsert({
        where: {
          patientId_branchId: { patientId: patient.id, branchId: params.branchId },
        },
        update: { lastVisitAt: new Date() },
        create: {
          patientId: patient.id,
          branchId: params.branchId,
          isHomeBranch: false,
        },
      });

      await recordAuditLog(
        {
          organizationId: ctx.organizationId,
          branchId: params.branchId,
          actorUserId: ctx.userId,
          action: "PATIENT_DOCUMENT_UPLOADED",
          entityType: "PatientDocument",
          entityId: doc.id,
          summary: `Uploaded ${params.category} document "${doc.title}" for ${patient.patientCode}`,
          newValues: {
            patientId: patient.id,
            title: doc.title,
            category: doc.category,
            fileName: doc.fileName,
            fileSizeBytes: doc.fileSizeBytes,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx
      );

      return doc;
    });
  } catch (err) {
    await deletePrivateFile(storedKey);
    throw err;
  }
}

export async function getPatientDocumentStream(
  ctx: AuthContext,
  patientId: string,
  documentId: string
) {
  const doc = await prisma.patientDocument.findFirst({
    where: {
      id: documentId,
      patientId,
      organizationId: ctx.organizationId,
    },
  });
  if (!doc) {
    throw new NotFoundError("Patient document not found.");
  }

  await assertBranchAccess(ctx, doc.branchId);
  const buffer = await readPrivateFile(doc.storedKey);
  return { doc, buffer };
}

export async function deletePatientDocument(
  ctx: AuthContext,
  patientId: string,
  documentId: string,
  meta: RequestMeta
) {
  const doc = await prisma.patientDocument.findFirst({
    where: {
      id: documentId,
      patientId,
      organizationId: ctx.organizationId,
    },
  });
  if (!doc) {
    throw new NotFoundError("Patient document not found.");
  }

  await assertBranchAccess(ctx, doc.branchId);

  await prisma.$transaction(async (tx) => {
    await tx.patientDocument.delete({ where: { id: doc.id } });
    await recordAuditLog(
      {
        organizationId: ctx.organizationId,
        branchId: doc.branchId,
        actorUserId: ctx.userId,
        action: "PATIENT_DOCUMENT_DELETED",
        entityType: "PatientDocument",
        entityId: doc.id,
        summary: `Deleted patient document "${doc.title}" (${doc.fileName})`,
        previousValues: {
          patientId: doc.patientId,
          title: doc.title,
          fileName: doc.fileName,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx
    );
  });

  await deletePrivateFile(doc.storedKey);
}

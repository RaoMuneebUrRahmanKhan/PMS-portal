"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarPlus,
  Building2,
  Phone,
  Mail,
  MapPin,
  AlertTriangle,
  Save,
  Upload,
  Download,
  Trash2,
  FileText,
  Clock,
  ShieldCheck,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime } from "@/lib/utils";
import {
  APPOINTMENT_STATUS_META,
  APPOINTMENT_TYPE_LABELS,
} from "@/modules/appointments/status-machine";
import type { AppointmentStatus, AppointmentTypeCode } from "@prisma/client";

interface MedicalHistoryJson {
  allergies?: string[];
  chronicConditions?: string[];
  currentMedications?: string[];
  surgicalHistory?: string;
  notes?: string;
}

interface DentalHistoryJson {
  previousTreatments?: string;
  chiefComplaints?: string;
  oralHygieneNotes?: string;
  lastDentalVisit?: string;
  smokingStatus?: string;
  notes?: string;
}

export interface PatientProfileData {
  id: string;
  patientCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  dateOfBirth: string | Date;
  gender: "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";
  phone: string;
  email: string | null;
  address: string | null;
  city: string | null;
  bloodGroup: string | null;
  status: "ACTIVE" | "INACTIVE";
  notes: string | null;
  registeredAt: string | Date;
  medicalHistory: unknown;
  dentalHistory: unknown;
  registeredBranch: { id: string; code: string; name: string; city: string };
  contacts: {
    id: string;
    name: string;
    relationship: string;
    phone: string;
    email: string | null;
    notes: string | null;
  }[];
  branchAccess: {
    id: string;
    isHomeBranch: boolean;
    firstVisitAt: string | Date;
    lastVisitAt: string | Date;
    branch: { id: string; code: string; name: string; city: string };
  }[];
  documents: {
    id: string;
    title: string;
    category: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    notes: string | null;
    createdAt: string | Date;
    branch: { id: string; code: string; name: string };
    uploadedBy: { firstName: string; lastName: string; employeeCode: string } | null;
    canDownload: boolean;
  }[];
  appointments: {
    id: string;
    appointmentCode: string;
    type: AppointmentTypeCode;
    status: AppointmentStatus;
    isWalkIn: boolean;
    scheduledStart: string | Date;
    scheduledEnd: string | Date;
    durationMinutes: number;
    reason: string | null;
    notes: string | null;
    cancellationReason: string | null;
    branch: { id: string; code: string; name: string };
    doctor: {
      id: string;
      doctorCode: string;
      firstName: string;
      lastName: string;
      specialization: string;
    };
    isAuthorizedBranch: boolean;
  }[];
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
}

interface PatientProfileProps {
  patient: PatientProfileData;
  branchOptions: BranchOption[];
  defaultBranchId: string;
  canEdit: boolean;
  canManageDocuments: boolean;
  canCreateAppointment: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function PatientProfile({
  patient: initialPatient,
  branchOptions,
  defaultBranchId,
  canEdit,
  canManageDocuments,
  canCreateAppointment,
}: PatientProfileProps) {
  const router = useRouter();
  const [patient, setPatient] = React.useState(initialPatient);
  const med = (patient.medicalHistory ?? {}) as MedicalHistoryJson;
  const dental = (patient.dentalHistory ?? {}) as DentalHistoryJson;
  const primaryContact = patient.contacts[0];

  React.useEffect(() => {
    setPatient(initialPatient);
  }, [initialPatient]);

  // Personal form
  const [personalForm, setPersonalForm] = React.useState({
    firstName: patient.firstName,
    lastName: patient.lastName,
    dateOfBirth: new Date(patient.dateOfBirth).toISOString().slice(0, 10),
    gender: patient.gender,
    phone: patient.phone,
    email: patient.email ?? "",
    address: patient.address ?? "",
    city: patient.city ?? "",
    bloodGroup: patient.bloodGroup ?? "",
    status: patient.status,
    notes: patient.notes ?? "",
    emergencyName: primaryContact?.name ?? "",
    emergencyRelationship: primaryContact?.relationship ?? "",
    emergencyPhone: primaryContact?.phone ?? "",
  });
  const [savingPersonal, setSavingPersonal] = React.useState(false);

  // Medical history form
  const [medForm, setMedForm] = React.useState({
    allergies: (med.allergies ?? []).join(", "),
    chronicConditions: (med.chronicConditions ?? []).join(", "),
    currentMedications: (med.currentMedications ?? []).join(", "),
    surgicalHistory: med.surgicalHistory ?? "",
    notes: med.notes ?? "",
  });
  const [savingMed, setSavingMed] = React.useState(false);

  // Dental history form
  const [dentalForm, setDentalForm] = React.useState({
    previousTreatments: dental.previousTreatments ?? "",
    chiefComplaints: dental.chiefComplaints ?? "",
    oralHygieneNotes: dental.oralHygieneNotes ?? "",
    lastDentalVisit: dental.lastDentalVisit ?? "",
    smokingStatus: dental.smokingStatus ?? "",
    notes: dental.notes ?? "",
  });
  const [savingDental, setSavingDental] = React.useState(false);

  // Document upload state
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [uploadCategory, setUploadCategory] = React.useState("XRAY");
  const [uploadBranchId, setUploadBranchId] = React.useState(
    defaultBranchId || branchOptions[0]?.id || ""
  );
  const [uploadNotes, setUploadNotes] = React.useState("");
  const [uploadFile, setUploadFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [deleteDocTarget, setDeleteDocTarget] = React.useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deletingDoc, setDeletingDoc] = React.useState(false);

  async function refreshPatient() {
    const res = await fetch(`/api/patients/${patient.id}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setPatient(json.patient);
    }
    router.refresh();
  }

  async function savePersonalInfo(e: React.FormEvent) {
    e.preventDefault();
    setSavingPersonal(true);
    try {
      const res = await fetch(`/api/patients/${patient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: personalForm.firstName,
          lastName: personalForm.lastName,
          dateOfBirth: personalForm.dateOfBirth,
          gender: personalForm.gender,
          phone: personalForm.phone,
          email: personalForm.email,
          address: personalForm.address,
          city: personalForm.city,
          bloodGroup: personalForm.bloodGroup,
          status: personalForm.status,
          notes: personalForm.notes,
          ...(personalForm.emergencyName.trim() && personalForm.emergencyPhone.trim()
            ? {
                emergencyContact: {
                  name: personalForm.emergencyName,
                  relationship: personalForm.emergencyRelationship || "Family",
                  phone: personalForm.emergencyPhone,
                  isEmergency: true,
                  isPrimary: true,
                },
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Save failed");
      toast.success("Personal information updated");
      await refreshPatient();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingPersonal(false);
    }
  }

  async function saveMedicalHistory(e: React.FormEvent) {
    e.preventDefault();
    setSavingMed(true);
    try {
      const splitList = (raw: string) =>
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

      const res = await fetch(`/api/patients/${patient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicalHistory: {
            allergies: splitList(medForm.allergies),
            chronicConditions: splitList(medForm.chronicConditions),
            currentMedications: splitList(medForm.currentMedications),
            surgicalHistory: medForm.surgicalHistory,
            notes: medForm.notes,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Save failed");
      toast.success("Medical history saved");
      await refreshPatient();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingMed(false);
    }
  }

  async function saveDentalHistory(e: React.FormEvent) {
    e.preventDefault();
    setSavingDental(true);
    try {
      const res = await fetch(`/api/patients/${patient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dentalHistory: dentalForm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Save failed");
      toast.success("Dental history saved");
      await refreshPatient();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingDental(false);
    }
  }

  async function handleDocumentUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      toast.error("Please choose a PDF or image file.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      fd.append("title", uploadTitle);
      fd.append("category", uploadCategory);
      fd.append("branchId", uploadBranchId);
      fd.append("notes", uploadNotes);

      const res = await fetch(`/api/patients/${patient.id}/documents`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Upload failed");
      toast.success("Document uploaded to private storage");
      setUploadTitle("");
      setUploadNotes("");
      setUploadFile(null);
      await refreshPatient();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function confirmDeleteDocument() {
    if (!deleteDocTarget) return;
    setDeletingDoc(true);
    try {
      const res = await fetch(
        `/api/patients/${patient.id}/documents/${deleteDocTarget.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Delete failed");
      toast.success(`Deleted "${deleteDocTarget.title}"`);
      setDeleteDocTarget(null);
      await refreshPatient();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingDoc(false);
    }
  }

  const visitHistory = React.useMemo(
    () =>
      patient.appointments.filter((a) =>
        ["COMPLETED", "IN_CONSULTATION", "CHECKED_IN", "NO_SHOW"].includes(a.status)
      ),
    [patient.appointments]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={patient.fullName}
        description={`Centralized patient record registered at ${patient.registeredBranch.name} (${patient.registeredBranch.code})`}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="font-mono text-teal-800 border-teal-200 bg-teal-50">
              {patient.patientCode}
            </Badge>
            <Badge variant={patient.status === "ACTIVE" ? "success" : "secondary"}>
              {patient.status}
            </Badge>
            {patient.bloodGroup && (
              <Badge variant="outline">Blood: {patient.bloodGroup}</Badge>
            )}
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/patients">
                <ArrowLeft className="h-4 w-4" />
                All Patients
              </Link>
            </Button>
            {canCreateAppointment && patient.status === "ACTIVE" && (
              <Button asChild size="sm">
                <Link href={`/appointments?patientId=${patient.id}&book=1`}>
                  <CalendarPlus className="h-4 w-4" />
                  Book Appointment
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* Medical Safety Alert Strip */}
      {((med.allergies && med.allergies.length > 0) ||
        (med.chronicConditions && med.chronicConditions.length > 0)) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex flex-wrap items-center gap-3 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
          <span className="font-semibold">Clinical Alerts:</span>
          {med.allergies?.map((a) => (
            <Badge key={a} variant="destructive" className="text-[11px]">
              Allergy: {a}
            </Badge>
          ))}
          {med.chronicConditions?.map((c) => (
            <Badge key={c} variant="warning" className="text-[11px]">
              {c}
            </Badge>
          ))}
        </div>
      )}

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="personal">Personal Information</TabsTrigger>
          <TabsTrigger value="medical">Medical History</TabsTrigger>
          <TabsTrigger value="dental">Dental History</TabsTrigger>
          <TabsTrigger value="appointments">
            Appointments ({patient.appointments.length})
          </TabsTrigger>
          <TabsTrigger value="visits">
            Visit History ({visitHistory.length})
          </TabsTrigger>
          <TabsTrigger value="documents">
            Documents ({patient.documents.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: OVERVIEW */}
        <TabsContent value="overview" className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Contact & Identity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2.5 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400" />
                <span>{patient.phone}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Mail className="h-4 w-4 text-slate-400" />
                <span>{patient.email ?? "No email on file"}</span>
              </div>
              <div className="flex items-start gap-2.5 text-slate-700">
                <MapPin className="h-4 w-4 text-slate-400 mt-0.5" />
                <span>
                  {[patient.address, patient.city].filter(Boolean).join(", ") ||
                    "No address recorded"}
                </span>
              </div>
              <div className="border-t pt-3 space-y-1 text-xs">
                <div className="font-semibold text-slate-700">Emergency Contact</div>
                {primaryContact ? (
                  <p className="text-muted-foreground">
                    {primaryContact.name} ({primaryContact.relationship}) ·{" "}
                    {primaryContact.phone}
                  </p>
                ) : (
                  <p className="text-muted-foreground">Not configured</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-teal-700" />
                Multi-Branch Access
              </CardTitle>
              <CardDescription>
                One centralized record shared across visited DaVinci branches
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {patient.branchAccess.map((ba) => (
                <div
                  key={ba.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-900">
                      {ba.branch.name}
                    </div>
                    <div className="text-muted-foreground font-mono">
                      {ba.branch.code} · {ba.branch.city}
                    </div>
                  </div>
                  <Badge variant={ba.isHomeBranch ? "info" : "secondary"}>
                    {ba.isHomeBranch ? "Home Branch" : "Visited"}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Clinical Snapshot</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <div className="font-semibold text-slate-700">Chief Dental Complaint</div>
                <p className="text-muted-foreground mt-0.5">
                  {dental.chiefComplaints || "No chief complaint recorded."}
                </p>
              </div>
              <div>
                <div className="font-semibold text-slate-700">Current Medications</div>
                <p className="text-muted-foreground mt-0.5">
                  {med.currentMedications?.length
                    ? med.currentMedications.join(", ")
                    : "None recorded."}
                </p>
              </div>
              <div>
                <div className="font-semibold text-slate-700">Registered On</div>
                <p className="text-muted-foreground mt-0.5">
                  {formatDateTime(patient.registeredAt)}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: PERSONAL INFORMATION */}
        <TabsContent value="personal">
          <Card>
            <CardHeader>
              <CardTitle>Personal & Emergency Contact Details</CardTitle>
              <CardDescription>
                Changes are audited and reflected across all authorized branches immediately.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={savePersonalInfo} className="space-y-4 max-w-3xl">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>First Name</Label>
                    <Input
                      disabled={!canEdit}
                      required
                      value={personalForm.firstName}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, firstName: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Last Name</Label>
                    <Input
                      disabled={!canEdit}
                      required
                      value={personalForm.lastName}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, lastName: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Date of Birth</Label>
                    <Input
                      type="date"
                      disabled={!canEdit}
                      value={personalForm.dateOfBirth}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, dateOfBirth: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Gender</Label>
                    <Select
                      disabled={!canEdit}
                      value={personalForm.gender}
                      onValueChange={(v) =>
                        setPersonalForm((s) => ({
                          ...s,
                          gender: v as PatientProfileData["gender"],
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="FEMALE">Female</SelectItem>
                        <SelectItem value="MALE">Male</SelectItem>
                        <SelectItem value="OTHER">Other</SelectItem>
                        <SelectItem value="PREFER_NOT_TO_SAY">Prefer not to say</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Patient Status</Label>
                    <Select
                      disabled={!canEdit}
                      value={personalForm.status}
                      onValueChange={(v) =>
                        setPersonalForm((s) => ({
                          ...s,
                          status: v as "ACTIVE" | "INACTIVE",
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ACTIVE">Active</SelectItem>
                        <SelectItem value="INACTIVE">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Phone</Label>
                    <Input
                      disabled={!canEdit}
                      value={personalForm.phone}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, phone: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      disabled={!canEdit}
                      value={personalForm.email}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, email: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Blood Group</Label>
                    <Input
                      disabled={!canEdit}
                      value={personalForm.bloodGroup}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, bloodGroup: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Address</Label>
                    <Input
                      disabled={!canEdit}
                      value={personalForm.address}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, address: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>City</Label>
                    <Input
                      disabled={!canEdit}
                      value={personalForm.city}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, city: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="rounded-xl border bg-slate-50/70 p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Emergency Contact
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      disabled={!canEdit}
                      placeholder="Full name"
                      value={personalForm.emergencyName}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, emergencyName: e.target.value }))
                      }
                    />
                    <Input
                      disabled={!canEdit}
                      placeholder="Relationship"
                      value={personalForm.emergencyRelationship}
                      onChange={(e) =>
                        setPersonalForm((s) => ({
                          ...s,
                          emergencyRelationship: e.target.value,
                        }))
                      }
                    />
                    <Input
                      disabled={!canEdit}
                      placeholder="Phone"
                      value={personalForm.emergencyPhone}
                      onChange={(e) =>
                        setPersonalForm((s) => ({ ...s, emergencyPhone: e.target.value }))
                      }
                    />
                  </div>
                </div>

                {canEdit && (
                  <Button type="submit" disabled={savingPersonal}>
                    {savingPersonal ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Personal Information
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: MEDICAL HISTORY */}
        <TabsContent value="medical">
          <Card>
            <CardHeader>
              <CardTitle>Medical History</CardTitle>
              <CardDescription>
                Allergies, chronic conditions, active medications, and surgical history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveMedicalHistory} className="space-y-4 max-w-3xl">
                <div className="space-y-1.5">
                  <Label>Allergies (comma-separated)</Label>
                  <Input
                    disabled={!canEdit}
                    placeholder="e.g. Penicillin, Latex, Lidocaine"
                    value={medForm.allergies}
                    onChange={(e) =>
                      setMedForm((s) => ({ ...s, allergies: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Chronic / Systemic Conditions (comma-separated)</Label>
                  <Input
                    disabled={!canEdit}
                    placeholder="e.g. Hypertension, Type 2 Diabetes, Asthma"
                    value={medForm.chronicConditions}
                    onChange={(e) =>
                      setMedForm((s) => ({ ...s, chronicConditions: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Current Medications (comma-separated)</Label>
                  <Input
                    disabled={!canEdit}
                    placeholder="e.g. Metformin 500mg, Aspirin 75mg"
                    value={medForm.currentMedications}
                    onChange={(e) =>
                      setMedForm((s) => ({ ...s, currentMedications: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Surgical History</Label>
                  <Textarea
                    disabled={!canEdit}
                    rows={2}
                    value={medForm.surgicalHistory}
                    onChange={(e) =>
                      setMedForm((s) => ({ ...s, surgicalHistory: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Clinical Precautions / Notes</Label>
                  <Textarea
                    disabled={!canEdit}
                    rows={3}
                    value={medForm.notes}
                    onChange={(e) =>
                      setMedForm((s) => ({ ...s, notes: e.target.value }))
                    }
                  />
                </div>
                {canEdit && (
                  <Button type="submit" disabled={savingMed}>
                    {savingMed ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Medical History
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: DENTAL HISTORY */}
        <TabsContent value="dental">
          <Card>
            <CardHeader>
              <CardTitle>Dental History</CardTitle>
              <CardDescription>
                Prior dental treatments, oral hygiene habits, and presenting complaints.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveDentalHistory} className="space-y-4 max-w-3xl">
                <div className="space-y-1.5">
                  <Label>Chief Dental Complaints</Label>
                  <Textarea
                    disabled={!canEdit}
                    rows={2}
                    value={dentalForm.chiefComplaints}
                    onChange={(e) =>
                      setDentalForm((s) => ({ ...s, chiefComplaints: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Previous Dental Treatments</Label>
                  <Textarea
                    disabled={!canEdit}
                    rows={3}
                    value={dentalForm.previousTreatments}
                    onChange={(e) =>
                      setDentalForm((s) => ({
                        ...s,
                        previousTreatments: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Last Dental Visit</Label>
                    <Input
                      type="date"
                      disabled={!canEdit}
                      value={dentalForm.lastDentalVisit}
                      onChange={(e) =>
                        setDentalForm((s) => ({
                          ...s,
                          lastDentalVisit: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Smoking / Tobacco Status</Label>
                    <Input
                      disabled={!canEdit}
                      placeholder="Non-smoker / Former / Active"
                      value={dentalForm.smokingStatus}
                      onChange={(e) =>
                        setDentalForm((s) => ({ ...s, smokingStatus: e.target.value }))
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Oral Hygiene Notes</Label>
                  <Textarea
                    disabled={!canEdit}
                    rows={2}
                    value={dentalForm.oralHygieneNotes}
                    onChange={(e) =>
                      setDentalForm((s) => ({ ...s, oralHygieneNotes: e.target.value }))
                    }
                  />
                </div>
                {canEdit && (
                  <Button type="submit" disabled={savingDental}>
                    {savingDental ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Dental History
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: APPOINTMENTS */}
        <TabsContent value="appointments">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Appointments</CardTitle>
                <CardDescription>
                  Scheduled, upcoming, and cancelled appointments across branches
                </CardDescription>
              </div>
              {canCreateAppointment && patient.status === "ACTIVE" && (
                <Button asChild size="sm">
                  <Link href={`/appointments?patientId=${patient.id}&book=1`}>
                    <CalendarPlus className="h-4 w-4" />
                    Schedule New
                  </Link>
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              {patient.appointments.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Clock}
                    title="No appointments recorded"
                    description="Book the patient's first dental consultation from the Appointment Calendar."
                  />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code & Date</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead>Doctor</TableHead>
                      <TableHead>Type & Reason</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {patient.appointments.map((apt) => (
                      <TableRow key={apt.id}>
                        <TableCell className="text-xs">
                          <div className="font-mono font-semibold text-slate-900">
                            {apt.appointmentCode}
                          </div>
                          <div className="text-muted-foreground">
                            {formatDateTime(apt.scheduledStart)} ({apt.durationMinutes}m)
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {apt.branch.code}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-slate-900">
                            Dr. {apt.doctor.firstName} {apt.doctor.lastName}
                          </div>
                          <div className="text-muted-foreground">
                            {apt.doctor.specialization}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs max-w-xs">
                          <div className="font-medium">
                            {APPOINTMENT_TYPE_LABELS[apt.type]}
                            {apt.isWalkIn && (
                              <Badge variant="info" className="ml-1.5 text-[10px]">
                                Walk-in
                              </Badge>
                            )}
                          </div>
                          {apt.reason && (
                            <div className="text-muted-foreground truncate">
                              {apt.reason}
                            </div>
                          )}
                          {apt.cancellationReason && (
                            <div className="text-rose-700 text-[11px]">
                              Cancel reason: {apt.cancellationReason}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={APPOINTMENT_STATUS_META[apt.status].badgeClass}
                          >
                            {APPOINTMENT_STATUS_META[apt.status].label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: VISIT HISTORY */}
        <TabsContent value="visits">
          <Card>
            <CardHeader>
              <CardTitle>Cross-Branch Visit Timeline</CardTitle>
              <CardDescription>
                Chronological history of clinic visits across all DaVinci branches (Phase 3 will link clinical EMR notes & odontogram versions directly here).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {visitHistory.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No completed or checked-in visits yet"
                  description="Once appointments are checked in or completed, they appear on the patient's chronological visit timeline."
                />
              ) : (
                <div className="space-y-3 border-l-2 border-teal-200 pl-4 ml-2">
                  {visitHistory.map((visit) => (
                    <div
                      key={visit.id}
                      className="rounded-xl border bg-card p-4 space-y-1.5 relative"
                    >
                      <span className="absolute -left-[25px] top-5 h-3 w-3 rounded-full bg-teal-600 ring-4 ring-background" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {APPOINTMENT_TYPE_LABELS[visit.type]}
                          </span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {visit.branch.name} ({visit.branch.code})
                          </Badge>
                          <Badge
                            variant="outline"
                            className={APPOINTMENT_STATUS_META[visit.status].badgeClass}
                          >
                            {APPOINTMENT_STATUS_META[visit.status].label}
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(visit.scheduledStart)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        Attending: Dr. {visit.doctor.firstName} {visit.doctor.lastName} ({visit.doctor.specialization})
                      </p>
                      {visit.reason && (
                        <p className="text-xs text-muted-foreground">
                          Reason: {visit.reason}
                        </p>
                      )}
                      {visit.notes && (
                        <p className="text-xs text-slate-600 bg-slate-50 rounded-md p-2">
                          {visit.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 7: DOCUMENTS (PRIVATE STORAGE) */}
        <TabsContent value="documents" className="grid gap-6 lg:grid-cols-3">
          {canManageDocuments && (
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Upload className="h-4 w-4 text-teal-700" />
                  Upload Medical Document
                </CardTitle>
                <CardDescription>
                  Stored in private server storage outside public web roots (PDF, JPEG, PNG, WebP up to 10 MB).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleDocumentUpload} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-title">Document Title *</Label>
                    <Input
                      id="doc-title"
                      required
                      placeholder="e.g. Panoramic OPG X-Ray"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-cat">Category</Label>
                    <Select value={uploadCategory} onValueChange={setUploadCategory}>
                      <SelectTrigger id="doc-cat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="XRAY">Dental X-Ray / OPG</SelectItem>
                        <SelectItem value="LAB_REPORT">Lab Report</SelectItem>
                        <SelectItem value="CONSENT_FORM">Consent Form</SelectItem>
                        <SelectItem value="PRESCRIPTION">Prescription</SelectItem>
                        <SelectItem value="CLINICAL_PHOTO">Clinical Photo</SelectItem>
                        <SelectItem value="ID_PROOF">ID Proof</SelectItem>
                        <SelectItem value="OTHER">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-branch">Originating Branch</Label>
                    <Select value={uploadBranchId} onValueChange={setUploadBranchId}>
                      <SelectTrigger id="doc-branch">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {branchOptions.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name} ({b.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-file">File *</Label>
                    <Input
                      id="doc-file"
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-notes">Notes</Label>
                    <Input
                      id="doc-notes"
                      placeholder="Optional clinical context"
                      value={uploadNotes}
                      onChange={(e) => setUploadNotes(e.target.value)}
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={uploading}>
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    Upload Privately
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={canManageDocuments ? "lg:col-span-2" : "lg:col-span-3"}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-700" />
                Private Patient Documents ({patient.documents.length})
              </CardTitle>
              <CardDescription>
                Downloads are served through authenticated, branch-authorized server streams.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {patient.documents.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No documents uploaded yet"
                  description="Upload X-rays, consent forms, lab reports, or clinical photos securely using private storage."
                />
              ) : (
                <div className="space-y-2.5">
                  {patient.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900">
                            {doc.title}
                          </span>
                          <Badge variant="info" className="text-[10px]">
                            {doc.category.replace(/_/g, " ")}
                          </Badge>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {doc.branch.code}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {doc.fileName} · {formatBytes(doc.fileSizeBytes)} · Uploaded{" "}
                          {formatDateTime(doc.createdAt)}
                          {doc.uploadedBy &&
                            ` by ${doc.uploadedBy.firstName} ${doc.uploadedBy.lastName}`}
                        </div>
                        {doc.notes && (
                          <div className="text-xs text-slate-600">{doc.notes}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {doc.canDownload ? (
                          <Button asChild variant="outline" size="sm">
                            <a
                              href={`/api/patients/${patient.id}/documents/${doc.id}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </a>
                          </Button>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Branch Restricted
                          </Badge>
                        )}
                        {canManageDocuments && doc.canDownload && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-rose-700 hover:bg-rose-50"
                            onClick={() =>
                              setDeleteDocTarget({ id: doc.id, title: doc.title })
                            }
                            title="Delete document"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Delete Document Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteDocTarget)}
        onOpenChange={(open) => !open && setDeleteDocTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Medical Document?</DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{deleteDocTarget?.title}&rdquo; from private storage and logs the deletion in the audit trail.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDocTarget(null)}
              disabled={deletingDoc}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDeleteDocument}
              disabled={deletingDoc}
            >
              {deletingDoc && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

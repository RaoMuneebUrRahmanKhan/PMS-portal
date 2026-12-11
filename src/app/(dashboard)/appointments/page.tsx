import { requireAuth, hasPermission } from "@/lib/permissions";
import { listAppointments } from "@/modules/appointments/service";
import { listDoctors } from "@/modules/doctors/service";
import { listPatients } from "@/modules/patients/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { AppointmentsManager } from "@/modules/appointments/components/appointments-manager";

export const metadata = {
  title: "Appointments & Calendar",
};

export const dynamic = "force-dynamic";

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ patientId?: string; book?: string }>;
}) {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "appointments:view")) {
    return <AccessDenied requiredPermission="appointments:view" />;
  }

  const sp = await searchParams;
  const now = new Date();
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);

  const [appointments, doctors, patientsData] = await Promise.all([
    listAppointments(ctx, {
      from: weekStart.toISOString(),
      to: weekEnd.toISOString(),
    }),
    listDoctors(ctx, { status: "ACTIVE" }),
    listPatients(ctx, { status: "ACTIVE", page: 1, pageSize: 50 }),
  ]);

  const defaultBranchId =
    ctx.activeBranchId ?? ctx.authorizedBranches[0]?.id ?? "";

  return (
    <AppointmentsManager
      initialAppointments={appointments}
      branchOptions={ctx.authorizedBranches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
      }))}
      doctorOptions={doctors.map((d) => ({
        id: d.id,
        doctorCode: d.doctorCode,
        fullName: d.fullName,
        specialization: d.specialization,
        branches: d.branches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          consultationFee: b.consultationFee,
        })),
      }))}
      patientOptions={patientsData.items.map((p) => ({
        id: p.id,
        patientCode: p.patientCode,
        fullName: p.fullName,
        phone: p.phone,
      }))}
      defaultBranchId={defaultBranchId}
      currency={ctx.currency}
      initialBookPatientId={sp.patientId}
      openBookingOnMount={sp.book === "1"}
      canCreate={hasPermission(ctx, "appointments:create")}
      canEdit={hasPermission(ctx, "appointments:edit")}
      canManageStatus={hasPermission(ctx, "appointments:manage")}
      canCancel={hasPermission(ctx, "appointments:delete")}
    />
  );
}

import { requireAuth, hasPermission } from "@/lib/permissions";
import { getPatientById } from "@/modules/patients/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { PatientProfile } from "@/modules/patients/components/patient-profile";

export const metadata = {
  title: "Patient Profile",
};

export const dynamic = "force-dynamic";

export default async function PatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "patients:view")) {
    return <AccessDenied requiredPermission="patients:view" />;
  }

  const patient = await getPatientById(ctx, id);
  const defaultBranchId =
    ctx.activeBranchId ?? ctx.authorizedBranches[0]?.id ?? "";

  return (
    <PatientProfile
      patient={patient}
      branchOptions={ctx.authorizedBranches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
      }))}
      defaultBranchId={defaultBranchId}
      canEdit={hasPermission(ctx, "patients:edit")}
      canManageDocuments={hasPermission(ctx, "patients:manage")}
      canCreateAppointment={hasPermission(ctx, "appointments:create")}
    />
  );
}

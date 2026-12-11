import { requireAuth, hasPermission } from "@/lib/permissions";
import { listPatients } from "@/modules/patients/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { PatientsManager } from "@/modules/patients/components/patients-manager";

export const metadata = {
  title: "Patients",
};

export const dynamic = "force-dynamic";

export default async function PatientsPage() {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "patients:view")) {
    return <AccessDenied requiredPermission="patients:view" />;
  }

  const initialData = await listPatients(ctx, {
    page: 1,
    pageSize: 15,
    scope: "ORGANIZATION",
  });

  const defaultBranchId =
    ctx.activeBranchId ?? ctx.authorizedBranches[0]?.id ?? "";

  return (
    <PatientsManager
      initialData={initialData}
      branchOptions={ctx.authorizedBranches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
      }))}
      defaultBranchId={defaultBranchId}
      canCreate={hasPermission(ctx, "patients:create")}
    />
  );
}

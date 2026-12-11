import { requireAuth, hasPermission } from "@/lib/permissions";
import { listDoctors } from "@/modules/doctors/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { DoctorsManager } from "@/modules/doctors/components/doctors-manager";

export const metadata = {
  title: "Doctors",
};

export const dynamic = "force-dynamic";

export default async function DoctorsPage() {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "doctors:view")) {
    return <AccessDenied requiredPermission="doctors:view" />;
  }

  const doctors = await listDoctors(ctx);

  return (
    <DoctorsManager
      initialDoctors={doctors}
      branchOptions={ctx.authorizedBranches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        city: b.city,
      }))}
      currency={ctx.currency}
      canCreate={hasPermission(ctx, "doctors:create")}
      canEdit={hasPermission(ctx, "doctors:edit")}
    />
  );
}

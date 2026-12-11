import { requireAuth, hasPermission } from "@/lib/permissions";
import { getDoctorById } from "@/modules/doctors/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { DoctorProfile } from "@/modules/doctors/components/doctor-profile";

export const metadata = {
  title: "Doctor Profile",
};

export const dynamic = "force-dynamic";

export default async function DoctorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "doctors:view")) {
    return <AccessDenied requiredPermission="doctors:view" />;
  }

  const doctor = await getDoctorById(ctx, id);

  return (
    <DoctorProfile
      doctor={doctor}
      authorizedBranchIds={ctx.authorizedBranches.map((b) => b.id)}
      allBranchesAccess={ctx.allBranchesAccess || ctx.isSuperAdmin}
      currency={ctx.currency}
      canManageSchedules={hasPermission(ctx, "doctors:manage")}
    />
  );
}

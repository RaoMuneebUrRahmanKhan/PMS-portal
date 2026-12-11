import { requireAuth, hasPermission } from "@/lib/permissions";
import { listUsers } from "@/modules/users/service";
import { listBranches } from "@/modules/branches/service";
import { prisma } from "@/lib/prisma";
import { AccessDenied } from "@/components/shared/access-denied";
import { StaffManager } from "@/modules/users/components/staff-manager";

export const metadata = {
  title: "Staff & Users",
};

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "users:view")) {
    return <AccessDenied requiredPermission="users:view" />;
  }

  const [users, branches, roles] = await Promise.all([
    listUsers(ctx),
    listBranches(ctx, { status: "ACTIVE" }),
    prisma.role.findMany({
      where: { organizationId: ctx.organizationId, isActive: true },
      select: { id: true, code: true, name: true, scope: true },
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    }),
  ]);

  return (
    <StaffManager
      initialUsers={users}
      branchOptions={branches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        city: b.city,
      }))}
      roleOptions={roles}
      canCreate={hasPermission(ctx, "users:create")}
      canEdit={hasPermission(ctx, "users:edit")}
      isSuperAdmin={ctx.isSuperAdmin}
    />
  );
}

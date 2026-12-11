import { requireAuth, hasPermission } from "@/lib/permissions";
import { listRolesAndPermissions } from "@/modules/rbac/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { RolesManager } from "@/modules/rbac/components/roles-manager";

export const metadata = {
  title: "Roles & Permissions",
};

export const dynamic = "force-dynamic";

export default async function RolesPage() {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "roles:view")) {
    return <AccessDenied requiredPermission="roles:view" />;
  }

  const data = await listRolesAndPermissions(ctx);

  return (
    <RolesManager
      initialRoles={data.roles}
      permissions={data.permissions}
      modules={data.modules}
      canCreate={hasPermission(ctx, "roles:create")}
      canEdit={hasPermission(ctx, "roles:edit")}
      canDelete={hasPermission(ctx, "roles:delete")}
    />
  );
}

import { requireAuth, hasPermission } from "@/lib/permissions";
import { listBranches } from "@/modules/branches/service";
import { AccessDenied } from "@/components/shared/access-denied";
import { BranchesManager } from "@/modules/branches/components/branches-manager";

export const metadata = {
  title: "Branches",
};

export const dynamic = "force-dynamic";

export default async function BranchesPage() {
  const ctx = await requireAuth();
  if (!hasPermission(ctx, "branches:view")) {
    return <AccessDenied requiredPermission="branches:view" />;
  }

  const branches = await listBranches(ctx);

  return (
    <BranchesManager
      initialBranches={branches}
      canCreate={hasPermission(ctx, "branches:create")}
      canEdit={hasPermission(ctx, "branches:edit")}
    />
  );
}

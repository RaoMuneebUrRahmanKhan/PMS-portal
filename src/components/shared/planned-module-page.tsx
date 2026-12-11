import { requireAuth, hasPermission } from "@/lib/permissions";
import { PLANNED_MODULES } from "@/modules/roadmap";
import { AccessDenied } from "@/components/shared/access-denied";
import { ModulePlaceholder } from "@/components/shared/module-placeholder";

export async function renderPlannedModulePage(slug: keyof typeof PLANNED_MODULES) {
  const ctx = await requireAuth();
  const config = PLANNED_MODULES[slug];

  if (!hasPermission(ctx, config.permission)) {
    return <AccessDenied requiredPermission={config.permission} />;
  }

  const activeBranch = ctx.activeBranchId
    ? ctx.authorizedBranches.find((b) => b.id === ctx.activeBranchId)
    : null;

  const activeBranchLabel = activeBranch
    ? `${activeBranch.name} (${activeBranch.code})`
    : "All Branches (Consolidated)";

  return (
    <ModulePlaceholder
      moduleConfig={config}
      activeBranchLabel={activeBranchLabel}
    />
  );
}

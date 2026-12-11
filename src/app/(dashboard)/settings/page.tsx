import { requireAuth, hasPermission } from "@/lib/permissions";
import { getSettingsOverview } from "@/modules/settings/service";
import { SettingsManager } from "@/modules/settings/components/settings-manager";

export const metadata = {
  title: "Settings",
};

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await requireAuth();
  const data = await getSettingsOverview(ctx);

  return (
    <SettingsManager
      organization={data.organization}
      sequenceCounters={data.sequenceCounters}
      mySessions={data.mySessions}
      canEditOrg={hasPermission(ctx, "settings:edit")}
    />
  );
}

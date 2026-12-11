import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Billing & Finance" };
export const dynamic = "force-dynamic";

export default async function BillingPage() {
  return renderPlannedModulePage("billing");
}

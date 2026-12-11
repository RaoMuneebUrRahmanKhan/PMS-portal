import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Inventory" };
export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  return renderPlannedModulePage("inventory");
}

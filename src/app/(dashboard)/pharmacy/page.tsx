import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Pharmacy" };
export const dynamic = "force-dynamic";

export default async function PharmacyPage() {
  return renderPlannedModulePage("pharmacy");
}

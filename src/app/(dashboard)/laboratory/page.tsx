import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Dental Laboratory" };
export const dynamic = "force-dynamic";

export default async function LaboratoryPage() {
  return renderPlannedModulePage("laboratory");
}

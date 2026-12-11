import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Treatment Plans" };
export const dynamic = "force-dynamic";

export default async function TreatmentsPage() {
  return renderPlannedModulePage("treatments");
}

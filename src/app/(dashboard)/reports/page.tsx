import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Reports & Analytics" };
export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  return renderPlannedModulePage("reports");
}

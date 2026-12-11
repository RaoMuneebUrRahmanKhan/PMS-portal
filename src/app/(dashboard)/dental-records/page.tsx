import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Dental EMR" };
export const dynamic = "force-dynamic";

export default async function DentalRecordsPage() {
  return renderPlannedModulePage("dental-records");
}

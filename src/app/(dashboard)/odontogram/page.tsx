import { renderPlannedModulePage } from "@/components/shared/planned-module-page";

export const metadata = { title: "Odontogram" };
export const dynamic = "force-dynamic";

export default async function OdontogramPage() {
  return renderPlannedModulePage("odontogram");
}

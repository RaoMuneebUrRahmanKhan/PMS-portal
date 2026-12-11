import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/permissions";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const authContext = await getAuthContext();
  if (!authContext) {
    redirect("/login");
  }

  return <AppShell authContext={authContext}>{children}</AppShell>;
}

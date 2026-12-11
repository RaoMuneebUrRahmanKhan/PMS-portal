import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/permissions";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (ctx) {
    redirect("/dashboard");
  }
  redirect("/login");
}

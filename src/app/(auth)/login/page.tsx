import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/permissions";
import { LoginForm } from "@/modules/auth/components/login-form";

export const metadata = {
  title: "Sign In",
};

export default async function LoginPage() {
  const ctx = await getAuthContext();
  if (ctx) {
    redirect("/dashboard");
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginForm />
    </Suspense>
  );
}

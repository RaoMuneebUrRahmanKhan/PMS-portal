"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Sparkles,
  Lock,
  Mail,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Building2,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid clinic email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  {
    label: "Super Admin",
    scope: "All Branches",
    email: "admin@davincidental.pk",
  },
  {
    label: "Branch Admin",
    scope: "Gulberg HQ Only",
    email: "gulberg.admin@davincidental.pk",
  },
  {
    label: "Dentist",
    scope: "Gulberg HQ Only",
    email: "dr.hamza@davincidental.pk",
  },
  {
    label: "Receptionist",
    scope: "DHA Phase 6 Only",
    email: "reception.dha@davincidental.pk",
  },
];

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [serverError, setServerError] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const result = await signIn("credentials", {
        email: values.email.trim().toLowerCase(),
        password: values.password,
        redirect: false,
      });

      if (!result || result.error) {
        setServerError(
          "Invalid email or password, or your staff account is inactive. Please check your credentials."
        );
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setServerError("Unable to reach authentication service. Please try again.");
    }
  }

  function fillDemoAccount(email: string) {
    form.setValue("email", email, { shouldValidate: true });
    form.setValue("password", "DaVinci@2026!", { shouldValidate: true });
    setServerError(null);
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 p-12 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(20,184,166,0.22),transparent_48%)]" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-500/20 border border-teal-400/30 text-teal-300">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">DaVinci Dental PMS</div>
            <div className="text-xs text-teal-300/90">
              Centralized Multi-Branch Clinical Operations
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-lg">
          <Badge className="bg-teal-500/15 text-teal-200 border-teal-400/30 hover:bg-teal-500/20">
            Phase 1 Foundation · Production Architecture
          </Badge>
          <h1 className="text-4xl font-semibold tracking-tight leading-tight">
            Unified clinical governance across every DaVinci branch.
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Built for multi-branch dental clinics with strict branch-level role
            authorization, database-backed session revocation, immutable audit
            logging, and an extensible modular monolith ready for EMR,
            Odontogram, Laboratory, Pharmacy, and Billing.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <Building2 className="h-5 w-5 text-teal-300 mb-2" />
              <div className="text-sm font-semibold">Multi-Branch Scoped</div>
              <p className="text-xs text-slate-400 mt-1">
                Every operational record and staff permission is strictly scoped to authorized branches.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <ShieldCheck className="h-5 w-5 text-teal-300 mb-2" />
              <div className="text-sm font-semibold">Auditable RBAC</div>
              <p className="text-xs text-slate-400 mt-1">
                10 clinical & administrative roles with server-enforced guards and full change diffs.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400 flex items-center justify-between">
          <span>DaVinci Dental Clinics · Internal Staff Portal</span>
          <span>PKR · Asia/Karachi</span>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-3 pb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900">DaVinci Dental PMS</div>
              <div className="text-xs text-teal-700">Internal Clinic Portal</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to your clinic workspace
            </h2>
            <p className="text-sm text-muted-foreground">
              Enter your DaVinci staff credentials to access your assigned branch.
            </p>
          </div>

          {serverError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardContent className="p-6">
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Work Email</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@davincidental.pk"
                      className="pl-9"
                      {...form.register("email")}
                    />
                  </div>
                  {form.formState.errors.email && (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-medium text-teal-700 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••••••"
                      className="pl-9 pr-9"
                      {...form.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {form.formState.errors.password && (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full h-10"
                  disabled={form.formState.isSubmitting}
                >
                  {form.formState.isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Local Seeded Accounts Quick Switcher for Testing */}
          {process.env.NODE_ENV !== "production" && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Seeded Test Accounts (Dev)
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  DaVinci@2026!
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemoAccount(acc.email)}
                    className="rounded-lg border bg-white px-2.5 py-2 text-left transition-colors hover:border-teal-300 hover:bg-teal-50/50"
                  >
                    <div className="text-xs font-semibold text-slate-800">
                      {acc.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {acc.scope}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

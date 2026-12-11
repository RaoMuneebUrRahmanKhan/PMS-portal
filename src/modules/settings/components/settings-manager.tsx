"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Building2,
  KeyRound,
  MonitorSmartphone,
  Save,
  LogOut,
  Loader2,
  Hash,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { formatDateTime } from "@/lib/utils";

interface SettingsManagerProps {
  organization: {
    id: string;
    name: string;
    code: string;
    currency: string;
    timezone: string;
    toothNumberingSystem: "FDI" | "UNIVERSAL";
    phone: string | null;
    email: string | null;
    website: string | null;
    address: string | null;
  };
  sequenceCounters: {
    id: string;
    key: string;
    prefix: string;
    currentValue: number;
    padding: number;
  }[];
  mySessions: {
    id: string;
    activeBranch: { code: string; name: string } | null;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string | Date;
    expiresAt: string | Date;
    isCurrent: boolean;
  }[];
  canEditOrg: boolean;
}

export function SettingsManager({
  organization,
  sequenceCounters,
  mySessions: initialSessions,
  canEditOrg,
}: SettingsManagerProps) {
  const router = useRouter();
  const [orgForm, setOrgForm] = React.useState({
    name: organization.name,
    currency: organization.currency,
    timezone: organization.timezone,
    toothNumberingSystem: organization.toothNumberingSystem,
    phone: organization.phone ?? "",
    email: organization.email ?? "",
    website: organization.website ?? "",
    address: organization.address ?? "",
  });
  const [savingOrg, setSavingOrg] = React.useState(false);

  const [pwForm, setPwForm] = React.useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    revokeOtherSessions: true,
  });
  const [savingPw, setSavingPw] = React.useState(false);
  const [sessions, setSessions] = React.useState(initialSessions);

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    setSavingOrg(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orgForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Update failed");
      toast.success("Organization settings updated");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSavingOrg(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPw(true);
    try {
      const res = await fetch("/api/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pwForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Password change failed");
      toast.success("Password updated successfully");
      setPwForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
        revokeOtherSessions: true,
      });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change password");
    } finally {
      setSavingPw(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/revoke`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Revocation failed");
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success("Session revoked");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not revoke session");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Security"
        description="Manage DaVinci Dental organization-wide clinical defaults, identifier sequences, password policy, and active sessions."
        badge={<Badge variant="outline" className="font-mono">{organization.code}</Badge>}
      />

      <Tabs defaultValue="organization">
        <TabsList>
          <TabsTrigger value="organization">Organization & Clinical Defaults</TabsTrigger>
          <TabsTrigger value="security">My Password & Sessions</TabsTrigger>
        </TabsList>

        <TabsContent value="organization" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-teal-700" />
                Organization Profile
              </CardTitle>
              <CardDescription>
                Global settings shared across all DaVinci Dental branches (currency, timezone, and default dental chart numbering).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveOrg} className="space-y-4 max-w-2xl">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="org-name">Organization Name</Label>
                    <Input
                      id="org-name"
                      disabled={!canEditOrg}
                      value={orgForm.name}
                      onChange={(e) =>
                        setOrgForm((s) => ({ ...s, name: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-tooth">Default Tooth Numbering</Label>
                    <Select
                      disabled={!canEditOrg}
                      value={orgForm.toothNumberingSystem}
                      onValueChange={(v) =>
                        setOrgForm((s) => ({
                          ...s,
                          toothNumberingSystem: v as "FDI" | "UNIVERSAL",
                        }))
                      }
                    >
                      <SelectTrigger id="org-tooth">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="FDI">FDI Two-Digit (ISO 3950)</SelectItem>
                        <SelectItem value="UNIVERSAL">Universal (1–32)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="org-currency">Currency</Label>
                    <Select
                      disabled={!canEditOrg}
                      value={orgForm.currency}
                      onValueChange={(v) =>
                        setOrgForm((s) => ({ ...s, currency: v }))
                      }
                    >
                      <SelectTrigger id="org-currency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PKR">PKR (Pakistani Rupee)</SelectItem>
                        <SelectItem value="USD">USD (US Dollar)</SelectItem>
                        <SelectItem value="AED">AED (UAE Dirham)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-tz">Timezone</Label>
                    <Input
                      id="org-tz"
                      disabled={!canEditOrg}
                      value={orgForm.timezone}
                      onChange={(e) =>
                        setOrgForm((s) => ({ ...s, timezone: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="org-phone">Central Phone</Label>
                    <Input
                      id="org-phone"
                      disabled={!canEditOrg}
                      value={orgForm.phone}
                      onChange={(e) =>
                        setOrgForm((s) => ({ ...s, phone: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="org-email">Operations Email</Label>
                    <Input
                      id="org-email"
                      type="email"
                      disabled={!canEditOrg}
                      value={orgForm.email}
                      onChange={(e) =>
                        setOrgForm((s) => ({ ...s, email: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="org-address">Headquarters Address</Label>
                  <Input
                    id="org-address"
                    disabled={!canEditOrg}
                    value={orgForm.address}
                    onChange={(e) =>
                      setOrgForm((s) => ({ ...s, address: e.target.value }))
                    }
                  />
                </div>

                {canEditOrg ? (
                  <Button type="submit" disabled={savingOrg}>
                    {savingOrg ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Organization Settings
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    View-only mode: contact a Super Admin to modify organization-wide defaults.
                  </p>
                )}
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Hash className="h-4 w-4 text-teal-700" />
                Organization-Wide ID Sequences
              </CardTitle>
              <CardDescription>
                Atomic PostgreSQL sequence counters ensuring globally unique IDs across all branches (Phase 1 EMP live; Phase 2–6 sequences pre-provisioned).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {sequenceCounters.map((seq) => (
                <div key={seq.id} className="rounded-xl border bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {seq.key}
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {seq.prefix}-{String(seq.currentValue + 1).padStart(seq.padding, "0")}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Next generated ID
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-teal-700" />
                Change Password
              </CardTitle>
              <CardDescription>
                Minimum 8 characters with uppercase, lowercase, and at least one number.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cur-pw">Current Password</Label>
                  <Input
                    id="cur-pw"
                    type="password"
                    required
                    value={pwForm.currentPassword}
                    onChange={(e) =>
                      setPwForm((s) => ({ ...s, currentPassword: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-pw">New Password</Label>
                  <Input
                    id="new-pw"
                    type="password"
                    required
                    value={pwForm.newPassword}
                    onChange={(e) =>
                      setPwForm((s) => ({ ...s, newPassword: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="conf-pw">Confirm New Password</Label>
                  <Input
                    id="conf-pw"
                    type="password"
                    required
                    value={pwForm.confirmPassword}
                    onChange={(e) =>
                      setPwForm((s) => ({ ...s, confirmPassword: e.target.value }))
                    }
                  />
                </div>
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="revoke-others"
                    checked={pwForm.revokeOtherSessions}
                    onCheckedChange={(v) =>
                      setPwForm((s) => ({ ...s, revokeOtherSessions: v }))
                    }
                  />
                  <Label htmlFor="revoke-others" className="text-xs font-normal cursor-pointer">
                    Revoke all other active sessions after password change
                  </Label>
                </div>
                <Button type="submit" disabled={savingPw}>
                  {savingPw && <Loader2 className="h-4 w-4 animate-spin" />}
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MonitorSmartphone className="h-4 w-4 text-teal-700" />
                My Active Sessions ({sessions.length})
              </CardTitle>
              <CardDescription>
                Database-verified sessions currently signed into your account.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-medium text-slate-900 flex items-center gap-1.5">
                      <span>
                        {s.activeBranch
                          ? `${s.activeBranch.name} (${s.activeBranch.code})`
                          : "All Branches"}
                      </span>
                      {s.isCurrent && <Badge variant="info">This Device</Badge>}
                    </div>
                    <div className="text-muted-foreground">
                      Started {formatDateTime(s.createdAt)} · Expires{" "}
                      {formatDateTime(s.expiresAt)}
                    </div>
                  </div>
                  {!s.isCurrent && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleRevokeSession(s.id)}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import {
  LayoutDashboard,
  Building2,
  Users,
  ShieldCheck,
  ScrollText,
  Settings,
  UserRound,
  CalendarDays,
  Stethoscope,
  FileHeart,
  Grid3x3,
  ClipboardList,
  FlaskConical,
  Pill,
  Boxes,
  Receipt,
  BarChart3,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Globe,
  Check,
  Sparkles,
  Loader2,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import type { AuthContext } from "@/lib/permissions";
import { NAV_GROUPS, type NavItemConfig } from "@/components/layout/nav-config";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ICON_MAP = {
  LayoutDashboard,
  Building2,
  Users,
  ShieldCheck,
  ScrollText,
  Settings,
  UserRound,
  CalendarDays,
  Stethoscope,
  FileHeart,
  Grid3x3,
  ClipboardList,
  FlaskConical,
  Pill,
  Boxes,
  Receipt,
  BarChart3,
};

interface AppShellProps {
  authContext: AuthContext;
  children: React.ReactNode;
}

export function AppShell({ authContext, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [switchingBranch, setSwitchingBranch] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const permSet = React.useMemo(
    () => new Set(authContext.effectivePermissions),
    [authContext.effectivePermissions]
  );

  const visibleGroups = React.useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => authContext.isSuperAdmin || permSet.has(item.permission)
      ),
    })).filter((group) => group.items.length > 0);
  }, [authContext.isSuperAdmin, permSet]);

  const activeBranch = authContext.activeBranchId
    ? authContext.authorizedBranches.find(
        (b) => b.id === authContext.activeBranchId
      ) ?? null
    : null;

  const primaryRoleName =
    authContext.roles[0]?.name ?? "Staff Member";

  async function handleBranchSwitch(branchId: string | null) {
    if (branchId === authContext.activeBranchId) return;
    setSwitchingBranch(true);
    try {
      const res = await fetch("/api/session/branch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "Failed to switch branch");
      }
      toast.success(
        branchId
          ? `Switched context to ${data.activeBranch?.name ?? "selected branch"}`
          : "Switched to Consolidated All-Branches view"
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not switch branch");
    } finally {
      setSwitchingBranch(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut({ callbackUrl: "/login" });
    } catch {
      setSigningOut(false);
      toast.error("Unable to sign out. Please try again.");
    }
  }

  function renderNavItem(item: NavItemConfig, onSelect?: () => void) {
    const Icon = ICON_MAP[item.icon];
    const isActive =
      pathname === item.href ||
      (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onSelect}
        className={cn(
          "group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all",
          isActive
            ? "bg-teal-50 text-teal-800 shadow-[inset_0_0_0_1px_rgba(13,148,136,0.18)]"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        )}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              isActive
                ? "text-teal-700"
                : "text-slate-400 group-hover:text-slate-600"
            )}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {item.phase > 1 && (
          <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-500">
            P{item.phase}
          </span>
        )}
      </Link>
    );
  }

  const sidebarContent = (onSelect?: () => void) => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center gap-3 border-b px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-sm">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-bold tracking-tight text-slate-900 truncate">
            DaVinci Dental
          </div>
          <div className="text-[11px] font-medium text-teal-700 truncate">
            Clinic Operations PMS
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.id} className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </div>
            {group.items.map((item) => renderNavItem(item, onSelect))}
          </div>
        ))}
      </nav>

      <div className="border-t p-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Platform Status
            </span>
            <Badge variant="success" className="text-[10px] px-1.5 py-0">
              Phase 1–2 Live
            </Badge>
          </div>
          <p className="text-xs text-slate-600 truncate">
            {authContext.organizationName}
          </p>
          <p className="text-[11px] text-slate-400">
            {authContext.currency} · {authContext.timezone}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:bg-white">
        {sidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b bg-white/90 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            {/* Branch Switcher */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="h-9 gap-2 max-w-[280px] sm:max-w-[340px] justify-between border-slate-200 bg-slate-50/70 hover:bg-slate-100"
                  disabled={switchingBranch}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {switchingBranch ? (
                      <Loader2 className="h-4 w-4 animate-spin text-teal-600 shrink-0" />
                    ) : activeBranch ? (
                      <Building2 className="h-4 w-4 text-teal-600 shrink-0" />
                    ) : (
                      <Globe className="h-4 w-4 text-teal-600 shrink-0" />
                    )}
                    <span className="truncate text-sm font-medium text-slate-800">
                      {activeBranch
                        ? `${activeBranch.name} (${activeBranch.code})`
                        : "All Branches (Consolidated)"}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-72">
                <DropdownMenuLabel>Active Branch Context</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(authContext.allBranchesAccess || authContext.isSuperAdmin) && (
                  <DropdownMenuItem
                    onClick={() => handleBranchSwitch(null)}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-teal-600" />
                      <span>
                        <span className="block font-medium">All Branches</span>
                        <span className="block text-xs text-muted-foreground">
                          Consolidated organization-wide view
                        </span>
                      </span>
                    </span>
                    {authContext.activeBranchId === null && (
                      <Check className="h-4 w-4 text-teal-600" />
                    )}
                  </DropdownMenuItem>
                )}
                {authContext.authorizedBranches.map((branch) => (
                  <DropdownMenuItem
                    key={branch.id}
                    onClick={() => handleBranchSwitch(branch.id)}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-4 w-4 text-slate-500 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-medium truncate">
                          {branch.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {branch.code} · {branch.city}
                        </span>
                      </span>
                    </span>
                    {authContext.activeBranchId === branch.id && (
                      <Check className="h-4 w-4 text-teal-600 shrink-0" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Right User Menu */}
          <div className="flex items-center gap-3">
            <Badge
              variant="info"
              className="hidden sm:inline-flex font-medium"
            >
              {primaryRoleName}
            </Badge>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-xl border border-transparent p-1 pr-2 hover:border-border hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-xs font-semibold text-white">
                    {getInitials(authContext.firstName, authContext.lastName)}
                  </div>
                  <div className="hidden md:block text-left">
                    <div className="text-sm font-medium leading-tight text-slate-900">
                      {authContext.fullName}
                    </div>
                    <div className="text-[11px] text-muted-foreground leading-tight">
                      {authContext.employeeCode}
                    </div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden md:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {authContext.fullName}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {authContext.email}
                    </p>
                    <p className="text-[11px] text-teal-700 font-medium">
                      {primaryRoleName} · {authContext.authorizedBranches.length}{" "}
                      branch{authContext.authorizedBranches.length === 1 ? "" : "es"}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings className="h-4 w-4 text-slate-500" />
                    Account & Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="text-rose-700 focus:bg-rose-50 focus:text-rose-800"
                >
                  <LogOut className="h-4 w-4" />
                  {signingOut ? "Signing out..." : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

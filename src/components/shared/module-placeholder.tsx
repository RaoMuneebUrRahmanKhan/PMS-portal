import Link from "next/link";
import { CheckCircle2, Layers, ShieldCheck, ArrowRight, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import type { PlannedModuleConfig } from "@/modules/roadmap";

interface ModulePlaceholderProps {
  moduleConfig: PlannedModuleConfig;
  activeBranchLabel: string;
}

export function ModulePlaceholder({
  moduleConfig,
  activeBranchLabel,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={moduleConfig.title}
        description={moduleConfig.summary}
        badge={
          <Badge variant="info">
            <Layers className="h-3 w-3" />
            Phase {moduleConfig.phase} Scheduled
          </Badge>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">
              Back to Operations Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <Card className="border-teal-200/80 bg-gradient-to-br from-white to-teal-50/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{moduleConfig.phaseName}</CardTitle>
              <CardDescription className="mt-1">
                This module is intentionally scoped for a subsequent build phase so Phase 1 stays focused on a verified core foundation.
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-1.5 py-1">
              <Building2 className="h-3.5 w-3.5 text-primary" />
              Active Context: {activeBranchLabel}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Planned Functional Capabilities
            </h4>
            <ul className="space-y-2.5">
              {moduleConfig.plannedCapabilities.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 rounded-xl border bg-card p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-800">
              <ShieldCheck className="h-4 w-4" />
              Phase 1 Architecture Readiness
            </div>
            <ul className="space-y-2.5">
              {moduleConfig.dataModelReadiness.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

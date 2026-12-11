import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface AccessDeniedProps {
  requiredPermission?: string;
  message?: string;
}

export function AccessDenied({
  requiredPermission,
  message = "Your assigned role and branch permissions do not allow access to this section.",
}: AccessDeniedProps) {
  return (
    <Card className="max-w-xl mx-auto mt-10">
      <CardContent className="p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 border border-rose-200">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-muted-foreground">{message}</p>
          {requiredPermission && (
            <p className="text-xs font-mono text-muted-foreground pt-1">
              Required permission: <span className="text-slate-700">{requiredPermission}</span>
            </p>
          )}
        </div>
        <div className="pt-2">
          <Button asChild variant="outline">
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4" />
              Return to Dashboard
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

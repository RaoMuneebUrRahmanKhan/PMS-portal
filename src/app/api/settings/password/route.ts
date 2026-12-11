import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { changePasswordSchema } from "@/modules/settings/schemas";
import { changeOwnPassword } from "@/modules/settings/service";

export async function POST(request: Request) {
  try {
    const ctx = await requireAuth();
    const body = await request.json();
    const parsed = changePasswordSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    await changeOwnPassword(ctx, parsed, meta);
    return NextResponse.json({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}

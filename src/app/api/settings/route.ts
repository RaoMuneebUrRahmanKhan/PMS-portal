import { NextResponse } from "next/server";
import { requireAuth, requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError } from "@/lib/errors";
import { updateOrganizationSchema } from "@/modules/settings/schemas";
import {
  getSettingsOverview,
  updateOrganizationSettings,
} from "@/modules/settings/service";

export async function GET() {
  try {
    const ctx = await requireAuth();
    const data = await getSettingsOverview(ctx);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requirePermission("settings:edit");
    const body = await request.json();
    const parsed = updateOrganizationSchema.parse(body);
    const meta = extractRequestMeta(request.headers);
    const organization = await updateOrganizationSettings(ctx, parsed, meta);
    return NextResponse.json({ organization });
  } catch (error) {
    return handleApiError(error);
  }
}

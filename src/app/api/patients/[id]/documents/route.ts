import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/permissions";
import { extractRequestMeta } from "@/lib/audit";
import { handleApiError, ValidationError } from "@/lib/errors";
import { documentCategorySchema } from "@/modules/patients/schemas";
import { uploadPatientDocument } from "@/modules/patients/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requirePermission("patients:manage");
    const formData = await request.formData();

    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ValidationError("Please select a file to upload.");
    }

    const title = String(formData.get("title") ?? "").trim();
    if (title.length < 2) {
      throw new ValidationError("Document title must be at least 2 characters.");
    }

    const category = documentCategorySchema.parse(
      String(formData.get("category") ?? "OTHER")
    );
    const branchId =
      String(formData.get("branchId") ?? "").trim() ||
      ctx.activeBranchId ||
      ctx.authorizedBranches[0]?.id;

    if (!branchId) {
      throw new ValidationError("Target branch is required for document upload.");
    }

    const notes = String(formData.get("notes") ?? "").trim();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const meta = extractRequestMeta(request.headers);

    const document = await uploadPatientDocument(
      ctx,
      {
        patientId: id,
        branchId,
        title,
        category,
        notes,
        fileName: file.name,
        mimeType: file.type,
        buffer,
      },
      meta
    );

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

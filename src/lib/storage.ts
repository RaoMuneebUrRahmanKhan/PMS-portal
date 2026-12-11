import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ValidationError } from "@/lib/errors";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function getStorageRoot(): string {
  const configured = process.env.PRIVATE_STORAGE_DIR;
  return configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), ".private-storage");
}

function assertSafeRelativeKey(storedKey: string): string {
  const root = getStorageRoot();
  const resolved = path.resolve(root, storedKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new ValidationError("Invalid storage key path.");
  }
  return resolved;
}

export function validateUploadFile(file: {
  name: string;
  type: string;
  size: number;
}) {
  if (!file.size || file.size <= 0) {
    throw new ValidationError("Uploaded file is empty.");
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ValidationError("File size must not exceed 10 MB.");
  }
  const ext = ALLOWED_MIME_TYPES[file.type];
  if (!ext) {
    throw new ValidationError(
      "Unsupported file type. Allowed formats: PDF, JPEG, PNG, and WebP."
    );
  }
  return { ext };
}

export async function savePrivatePatientDocument(params: {
  organizationId: string;
  patientId: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ storedKey: string; sanitizedName: string }> {
  const { ext } = validateUploadFile({
    name: params.originalName,
    type: params.mimeType,
    size: params.buffer.byteLength,
  });

  const sanitizedName = params.originalName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);

  const fileId = crypto.randomUUID();
  const storedKey = path.posix.join(
    "patient-documents",
    params.organizationId,
    params.patientId,
    `${fileId}${ext}`
  );

  const fullPath = assertSafeRelativeKey(storedKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);

  return { storedKey, sanitizedName };
}

export async function readPrivateFile(storedKey: string): Promise<Buffer> {
  const fullPath = assertSafeRelativeKey(storedKey);
  return fs.readFile(fullPath);
}

export async function deletePrivateFile(storedKey: string): Promise<void> {
  const fullPath = assertSafeRelativeKey(storedKey);
  await fs.unlink(fullPath).catch(() => {});
}

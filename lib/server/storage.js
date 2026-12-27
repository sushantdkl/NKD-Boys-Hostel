import "server-only";
import crypto from "node:crypto";
import path from "node:path";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { db } from "@/lib/db";
import { invalid } from "@/lib/server/result";

/* ==========================================================================
   FILE STORAGE

   Bytes live behind a driver; metadata lives in FileAttachment. Development
   writes under ./storage; production points STORAGE_PROVIDER at S3 and nothing
   else in the application changes.

   Every upload is validated for MIME type and size BEFORE it is written, and
   the stored key is generated here - never taken from the client's filename,
   which is untrusted and a path-traversal vector.
   ========================================================================== */

/** What each kind of document is allowed to be. */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const DOC_TYPES = ["application/pdf", ...IMAGE_TYPES];

export const ALLOWED_MIME_BY_KIND = {
  RESIDENT_PHOTO: IMAGE_TYPES,
  IDENTIFICATION: DOC_TYPES,
  GUARDIAN_DOCUMENT: DOC_TYPES,
  COLLEGE_ID: DOC_TYPES,
  ADMISSION_AGREEMENT: DOC_TYPES,
  LEAVE_APPLICATION: DOC_TYPES,
  REMOVAL_PROOF: DOC_TYPES,
  PURCHASE_INVOICE: DOC_TYPES,
  PAYMENT_RECEIPT: DOC_TYPES,
  DAMAGE_IMAGE: IMAGE_TYPES,
  COMPLAINT_ATTACHMENT: DOC_TYPES,
  STAFF_DOCUMENT: DOC_TYPES,
  OTHER: DOC_TYPES,
};

const EXTENSION_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

function maxBytes() {
  const mb = Number(process.env.STORAGE_MAX_UPLOAD_MB ?? 15);
  return (Number.isFinite(mb) && mb > 0 ? mb : 15) * 1024 * 1024;
}

function provider() {
  return process.env.STORAGE_PROVIDER === "S3" ? "S3" : "LOCAL";
}

// --------------------------------------------------------------------------
// Drivers
// --------------------------------------------------------------------------

/* The storage root is runtime configuration, not a build-time import. Turbopack
   statically analyses filesystem calls and, seeing a path built from an env var,
   would trace the ENTIRE project into the server bundle. The `turbopackIgnore`
   comments tell it these paths are resolved at runtime and need no tracing. */
function storageRoot() {
  return path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_LOCAL_DIR || "./storage");
}

/** Resolves a key under the storage root, refusing anything that escapes it. */
function resolveTarget(key) {
  const root = storageRoot();
  const target = path.join(/* turbopackIgnore: true */ root, key);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw invalid("Invalid storage key.");
  }
  return target;
}

const localDriver = {
  async put(key, buffer) {
    const target = resolveTarget(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, buffer);
  },
  async get(key) {
    return readFile(resolveTarget(key));
  },
  async remove(key) {
    await unlink(resolveTarget(key)).catch(() => {});
  },
};

/* Deliberately unimplemented until a bucket exists. Throwing a clear error is
   better than silently writing to disk in production. */
const s3Driver = {
  async put() {
    throw new Error("S3 storage driver is not configured. Set STORAGE_PROVIDER=LOCAL or implement the S3 driver.");
  },
  async get() {
    throw new Error("S3 storage driver is not configured.");
  },
  async remove() {
    throw new Error("S3 storage driver is not configured.");
  },
};

function driver() {
  return provider() === "S3" ? s3Driver : localDriver;
}

// --------------------------------------------------------------------------
// Public API
// --------------------------------------------------------------------------

/**
 * Validates and stores an upload, returning the FileAttachment row.
 *
 * @param {object} params
 * @param {File|Blob} params.file  from a multipart FormData
 * @param {string} params.kind     a DocumentKind
 * @param {string} [params.uploadedById]
 * @param {object} [params.tx]     store metadata inside a caller transaction
 */
export async function storeUpload({ file, kind, uploadedById, tx }) {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw invalid("No file was uploaded.");
  }

  const allowed = ALLOWED_MIME_BY_KIND[kind] ?? DOC_TYPES;
  const mimeType = file.type || "application/octet-stream";

  if (!allowed.includes(mimeType)) {
    throw invalid(
      `That file type is not accepted here. Allowed: ${allowed
        .map((m) => EXTENSION_BY_MIME[m] ?? m)
        .join(", ")}.`
    );
  }

  const limit = maxBytes();
  if (file.size > limit) {
    throw invalid(`File is too large. The limit is ${Math.round(limit / 1024 / 1024)} MB.`);
  }
  if (file.size <= 0) {
    throw invalid("That file is empty.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  /* Cheap magic-number check, so a .exe renamed to .pdf does not get through
     on the strength of a client-supplied Content-Type alone. */
  if (!looksLike(mimeType, buffer)) {
    throw invalid("That file's contents do not match its type.");
  }

  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  const extension = EXTENSION_BY_MIME[mimeType] ?? "";
  const today = new Date();
  const key = [
    kind.toLowerCase(),
    String(today.getUTCFullYear()),
    String(today.getUTCMonth() + 1).padStart(2, "0"),
    `${crypto.randomBytes(16).toString("hex")}${extension}`,
  ].join("/");

  await driver().put(key, buffer);

  const client = tx ?? db;
  try {
    return await client.fileAttachment.create({
      data: {
        provider: provider(),
        storageKey: key,
        originalName: sanitiseName(file.name),
        mimeType,
        sizeBytes: buffer.length,
        checksum,
        kind,
        uploadedById: uploadedById ?? null,
      },
    });
  } catch (error) {
    /* Metadata failed to save - do not leave an orphan blob behind. */
    await driver().remove(key).catch(() => {});
    throw error;
  }
}

/** Reads the bytes for a stored attachment. */
export async function readFileBytes(fileAttachment) {
  return driver().get(fileAttachment.storageKey);
}

/**
 * Removes the bytes for an attachment. The FileAttachment row is kept, because
 * documents are referenced from records that must retain their history.
 */
export async function purgeBytes(fileAttachment) {
  await driver().remove(fileAttachment.storageKey);
}

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

/* The original name is shown to operators; strip anything that could be
   interpreted as a path or as markup. */
function sanitiseName(name) {
  return String(name || "upload")
    .replace(/[/\\]/g, "_")
    .replace(/[<>:"|?*\u0000-\u001f]/g, "")
    .trim()
    .slice(0, 200) || "upload";
}

function looksLike(mimeType, buffer) {
  if (buffer.length < 4) return false;
  const b = buffer;
  switch (mimeType) {
    case "application/pdf":
      return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
    case "image/png":
      return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    case "image/jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/webp":
      return b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
    default:
      return true;
  }
}

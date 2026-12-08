import "server-only";
import fs from "node:fs";
import path from "node:path";
import { get, id, nowIso, run } from "./db";

/**
 * Private media storage (V4 §27 photo privacy). Files live outside /public and
 * are only served through an authorised route. Production should swap this
 * for private object storage with signed, expiring URLs.
 */
const STORAGE_DIR = path.join(process.cwd(), "storage", "private");
const MAX_BYTES = 5 * 1024 * 1024;

const SIGNATURES: { mime: string; ext: string; test: (b: Uint8Array) => boolean }[] = [
  { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    mime: "image/webp",
    ext: "webp",
    test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45,
  },
];

export class MediaError extends Error {}

/** Checks a photo's size and real type from its bytes (never the client's declared type). */
export async function readPhotoBytes(file: File) {
  if (file.size === 0) throw new MediaError("Choose a photo first.");
  if (file.size > MAX_BYTES) throw new MediaError("Photo is larger than 5 MB. Try a smaller image.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = SIGNATURES.find((s) => s.test(bytes));
  if (!kind) throw new MediaError("Use a JPEG, PNG or WebP photo.");
  return { bytes, mime: kind.mime, ext: kind.ext };
}

export async function savePhoto(file: File, ownerUserId: string | null, retention: "standard" | "ephemeral", purpose = "consultation") {
  if (file.size === 0) return null;
  const { bytes, ...kind } = await readPhotoBytes(file);
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  const mediaId = id("med");
  const rel = `${mediaId}.${kind.ext}`;
  fs.writeFileSync(path.join(STORAGE_DIR, rel), bytes);
  run(
    `INSERT INTO media (id, owner_user_id, storage_path, mime, bytes, purpose, retention, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    mediaId,
    ownerUserId,
    rel,
    kind.mime,
    bytes.length,
    purpose,
    retention,
    nowIso(),
  );
  return mediaId;
}

export function readMedia(mediaId: string) {
  const m = get<{ storage_path: string; mime: string; deleted_at: string | null }>(
    `SELECT storage_path, mime, deleted_at FROM media WHERE id = ?`,
    mediaId,
  );
  if (!m || m.deleted_at) return null;
  const full = path.join(STORAGE_DIR, path.basename(m.storage_path));
  if (!fs.existsSync(full)) return null;
  return { bytes: fs.readFileSync(full), mime: m.mime };
}

export function deleteMedia(mediaId: string) {
  const m = get<{ storage_path: string }>(`SELECT storage_path FROM media WHERE id = ?`, mediaId);
  if (!m) return;
  const full = path.join(STORAGE_DIR, path.basename(m.storage_path));
  fs.rmSync(full, { force: true });
  run(`UPDATE media SET deleted_at = ? WHERE id = ?`, nowIso(), mediaId);
}

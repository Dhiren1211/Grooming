import { currentUser } from "@/lib/auth";
import { get, id, nowIso, run } from "@/lib/db";
import { audit } from "@/lib/audit";
import { MediaError, readMedia, readPhotoBytes } from "@/lib/media";
import { PREVIEW_PROVIDER, PreviewError, generateHaircutPreview, previewEnabled, type PreviewStyle } from "@/lib/preview";
import type { ConsultationResult } from "@/lib/consultation";

// Cost and abuse cap: one preview every 20 seconds and 12 a day per customer (in-memory, per server).
const last = new Map<string, number>();
const daily = new Map<string, { day: string; n: number }>();
const COOLDOWN_MS = 20_000;
const PER_DAY = 12;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * POST multipart: consultation, option (index), consent=on, and either photo (a file) or
 * useSaved=1 (the photo already attached to that consultation). Returns { image: dataURL }.
 * Nothing is written to disk: the preview goes straight back to the browser.
 */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return json({ error: "Sign in again to make a preview." }, 401);
  if (!previewEnabled()) return json({ error: "Previews aren’t switched on yet." }, 503);

  let fd: FormData;
  try {
    fd = await request.formData();
  } catch {
    return json({ error: "Send the photo again." }, 400);
  }
  if (fd.get("consent") !== "on") return json({ error: `Tick the box to send this photo to ${PREVIEW_PROVIDER} first.` }, 400);

  const c = get<{ id: string; customer_user_id: string; result_json: string | null; photo_media_id: string | null }>(
    `SELECT id, customer_user_id, result_json, photo_media_id FROM consultations WHERE id = ? AND deleted_at IS NULL`,
    String(fd.get("consultation") ?? ""),
  );
  if (!c || c.customer_user_id !== user.id || !c.result_json) return json({ error: "Consultation not found." }, 404);
  const result = JSON.parse(c.result_json) as ConsultationResult;
  const index = Number(fd.get("option"));
  const option = Number.isInteger(index) ? result.options[index] : undefined;
  if (!option) return json({ error: "Choose one of the suggested styles." }, 400);

  const now = Date.now();
  if (now - (last.get(user.id) ?? 0) < COOLDOWN_MS) return json({ error: "One moment: wait a few seconds between previews." }, 429);
  const day = new Date().toISOString().slice(0, 10);
  const used = daily.get(user.id);
  const count = used?.day === day ? used.n : 0;
  if (count >= PER_DAY) return json({ error: `That’s today’s ${PER_DAY} previews. Try again tomorrow.` }, 429);

  let photo: { bytes: Uint8Array; mime: string };
  try {
    const file = fd.get("photo");
    if (file instanceof File && file.size > 0) {
      photo = await readPhotoBytes(file);
    } else if (fd.get("useSaved") === "1" && c.photo_media_id) {
      const saved = readMedia(c.photo_media_id);
      if (!saved) return json({ error: "Your saved photo is gone. Choose a photo instead." }, 400);
      photo = { bytes: new Uint8Array(saved.bytes), mime: saved.mime };
    } else {
      return json({ error: "Choose a photo of yourself first." }, 400);
    }
  } catch (e) {
    if (e instanceof MediaError) return json({ error: e.message }, 400);
    throw e;
  }

  // The barber notes describe the top pick; the other options are described by their own text.
  const ins = result.instruction;
  const style: PreviewStyle = {
    name: option.name,
    details:
      index === 0
        ? [ins.top && `Top: ${ins.top}`, ins.sides && `Sides: ${ins.sides}`, ins.back_and_neckline && `Back and neckline: ${ins.back_and_neckline}`, ins.transition && `Transition: ${ins.transition}`, ins.beard && `Beard: ${ins.beard}`, ins.styling && `Styling: ${ins.styling}`].filter((d): d is string => Boolean(d))
        : [option.why_it_fits],
  };

  last.set(user.id, now);
  daily.set(user.id, { day, n: count + 1 });
  // A separate yes for each preview (consent purpose: ai_preview_photo), recorded before the photo leaves.
  run(
    `INSERT INTO consent_records (id, user_id, subject_ref, purpose, granted, policy_version, created_at) VALUES (?, ?, ?, 'ai_preview_photo', 1, '2026-12', ?)`,
    id("cns"),
    user.id,
    c.id,
    nowIso(),
  );

  try {
    const img = await generateHaircutPreview(photo, style);
    audit({ actor: user.id, orgId: null, action: "consultation.preview_generated", resourceType: "consultation", resourceId: c.id, data: { provider: PREVIEW_PROVIDER, option: index } });
    return json({ image: `data:${img.mime};base64,${img.data}` });
  } catch (e) {
    if (e instanceof PreviewError) return json({ error: e.message }, e.status);
    console.error("preview error", e);
    return json({ error: "The preview couldn’t be made. Try again." }, 500);
  }
}

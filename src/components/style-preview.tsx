"use client";

import { useEffect, useState } from "react";
import { Download, ImageUp, Sparkles } from "lucide-react";
import { Card, buttonClass, cx } from "./ui";
import { PREVIEW_EVENT } from "./preview-style-button";

/**
 * "See it on you": the customer's photo with a suggested cut, made by the preview service only
 * after they tick consent for that one preview. The photo and the preview live in this page only.
 */
export function StylePreview({
  consultationId,
  options,
  savedPhotoId,
  enabled,
  provider,
}: {
  consultationId: string;
  options: string[];
  /** The photo already attached to this consultation (served by the private media route), if any. */
  savedPhotoId: string | null;
  enabled: boolean;
  provider: string;
}) {
  const hasSavedPhoto = Boolean(savedPhotoId);
  const [option, setOption] = useState(0);
  const [source, setSource] = useState<"saved" | "new">(hasSavedPhoto ? "saved" : "new");
  const [file, setFile] = useState<File | null>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ src: string; style: string } | null>(null);

  // A style card's "Preview on me" picks that style here.
  useEffect(() => {
    const pickStyle = (e: Event) => {
      const i = (e as CustomEvent<number>).detail;
      if (Number.isInteger(i) && i >= 0 && i < options.length) setOption(i);
    };
    window.addEventListener(PREVIEW_EVENT, pickStyle);
    return () => window.removeEventListener(PREVIEW_EVENT, pickStyle);
  }, [options.length]);

  // The chosen photo is shown from memory (an object URL), released when replaced or on leaving.
  function choose(next: File | null) {
    setFile(next);
    setLocalUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return next ? URL.createObjectURL(next) : null;
    });
  }
  useEffect(() => () => {
    if (localUrl) URL.revokeObjectURL(localUrl);
  }, [localUrl]);

  const before = source === "saved" && savedPhotoId ? `/api/media/${savedPhotoId}` : localUrl;
  const ready = enabled && consent && !busy && (source === "saved" ? hasSavedPhoto : Boolean(file));

  async function generate() {
    setError("");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("consultation", consultationId);
      fd.set("option", String(option));
      fd.set("consent", consent ? "on" : "");
      if (source === "saved") fd.set("useSaved", "1");
      else if (file) fd.set("photo", file);
      const res = await fetch("/api/preview", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { image?: string; error?: string };
      if (!res.ok || !body.image) throw new Error(body.error || "The preview couldn’t be made. Try again.");
      setPreview({ src: body.image, style: options[option] });
      setConsent(false); // a new yes for the next preview
    } catch (e) {
      setError(e instanceof Error ? e.message : "The preview couldn’t be made. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="preview" aria-labelledby="preview-h" className="flex scroll-mt-28 flex-col gap-4">
      <div>
        <h2 id="preview-h" className="font-display text-[32px] leading-tight">See it on you</h2>
        <p className="mt-1 text-sm text-ink-muted">An AI image of your own photo with one of the suggested cuts. Illustrative: your barber decides what your hair allows.</p>
      </div>

      {/* With previews off the panel still shows what it does, its controls resting. */}
      <Card className="grid gap-6 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <fieldset disabled={!enabled} className="flex min-w-0 flex-col gap-5 disabled:opacity-60">
            {!enabled && (
              <p className="inline-flex items-center gap-2 self-start rounded-full bg-brass-soft px-3 py-1 text-[13px] font-medium text-ink">
                <Sparkles aria-hidden="true" className="size-3.5 text-brass" />
                Previews are coming soon
              </p>
            )}
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Style</legend>
              <div className="flex flex-wrap gap-2">
                {options.map((name, i) => (
                  <label key={name} className={cx("inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-[15px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brass", option === i ? "border-ink bg-ink text-ivory" : "border-line-strong hover:border-ink")}>
                    <input type="radio" name="preview-style" value={i} checked={option === i} onChange={() => setOption(i)} className="sr-only" />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Photo</legend>
              {hasSavedPhoto && (
                <div className="flex flex-wrap gap-4 text-[15px]">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2"><input type="radio" name="preview-source" checked={source === "saved"} onChange={() => setSource("saved")} className="size-4 accent-action" />The photo you added</label>
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2"><input type="radio" name="preview-source" checked={source === "new"} onChange={() => setSource("new")} className="size-4 accent-action" />Another photo</label>
                </div>
              )}
              {source === "new" && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-3 text-[15px] hover:border-ink">
                  <ImageUp aria-hidden="true" className="size-5 text-ink-muted" />
                  <span className="min-w-0 truncate">{file ? file.name : "Choose a clear, front-facing photo (JPEG, PNG or WebP, up to 5 MB)"}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
                </label>
              )}
            </fieldset>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-brass-soft/60 p-4 text-sm leading-relaxed">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-action" />
              <span>
                Send this photo to <strong>{provider}</strong> to make one preview. Tonsor doesn’t keep the photo you choose here or the preview; {provider} processes it under its own terms. I’m the person in the photo, or have their permission.
              </span>
            </label>

            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <button type="button" onClick={generate} disabled={!ready} className={cx(buttonClass({ size: "lg" }), "gap-2 self-start disabled:cursor-not-allowed disabled:opacity-50")}>
              <Sparkles aria-hidden="true" className="size-4" />
              {busy ? "Making your preview… (up to a minute)" : `Preview ${options[option]}`}
            </button>
          </fieldset>

          <div className="grid grid-cols-2 gap-3" aria-live="polite">
            <figure className="flex flex-col gap-2">
              <div className="aspect-[3/4] overflow-hidden rounded-xl bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {before && <img src={before} alt="Your photo" className="size-full object-cover" />}
              </div>
              <figcaption className="text-[13px] text-ink-muted">Now</figcaption>
            </figure>
            <figure className="flex flex-col gap-2">
              <div className={cx("flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-sand", busy && "animate-pulse")}>
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview.src} alt={`AI preview of you with a ${preview.style}`} className="size-full object-cover" />
                ) : (
                  <Sparkles aria-hidden="true" className="size-6 text-ink-muted" />
                )}
              </div>
              <figcaption className="flex items-center justify-between gap-2 text-[13px] text-ink-muted">
                <span className="truncate">{preview ? `${preview.style} (AI)` : "Preview"}</span>
                {preview && (
                  <a href={preview.src} download={`tonsor-preview-${preview.style.toLowerCase().replace(/\W+/g, "-")}.png`} className="inline-flex min-h-9 items-center gap-1 font-medium text-ink hover:underline">
                    <Download aria-hidden="true" className="size-3.5" />Save
                  </a>
                )}
              </figcaption>
            </figure>
          </div>
      </Card>
    </section>
  );
}


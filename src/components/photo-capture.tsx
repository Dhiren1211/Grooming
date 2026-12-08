"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImageUp, RefreshCw, SwitchCamera, X } from "lucide-react";
import { buttonClass, cx } from "./ui";

const MAX_SIDE = 1600;

/**
 * Photo step: upload a file, or take one now with the camera. Either way the image lands in the
 * form's `photo` file input, so the server action receives it exactly like an upload.
 * The camera stream never leaves the browser; only the still you keep is sent with the form.
 */
export function PhotoCapture({ name = "photo", facing: initialFacing = "user" }: { name?: string; facing?: "user" | "environment" }) {
  const input = useRef<HTMLInputElement>(null);
  const fallback = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [camOpen, setCamOpen] = useState(false);
  const [facing, setFacing] = useState(initialFacing);
  const [error, setError] = useState("");
  const [shot, setShot] = useState<Blob | null>(null);
  const [shotUrl, setShotUrl] = useState<string | null>(null);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (shotUrl) URL.revokeObjectURL(shotUrl); }, [shotUrl]);

  /** Put a file into the real form input so it submits with the form. */
  const attachFile = (file: File) => {
    const dt = new DataTransfer();
    dt.items.add(file);
    if (input.current) input.current.files = dt.files;
    setPreview(URL.createObjectURL(file));
    setFileName(file.name);
    setError("");
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      setError("That photo is over 5 MB. Try another, or take one with the camera.");
      e.target.value = "";
      return;
    }
    if (e.target !== input.current) attachFile(f);
    else {
      setPreview(URL.createObjectURL(f));
      setFileName(f.name);
      setError("");
    }
  };

  const start = async (mode: "user" | "environment" = facing) => {
    setError("");
    setShot(null);
    setShotUrl(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      // No camera API (or not a secure page): the phone's own camera opens through the file picker.
      fallback.current?.click();
      return;
    }
    try {
      stop();
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      stream.current = s;
      setCamOpen(true);
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setError(denied ? "Camera access is blocked. Allow it in your browser settings, or upload a photo instead." : "No camera found. Upload a photo instead.");
      setCamOpen(false);
    }
  };

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const ctx = c.getContext("2d")!;
    // The selfie preview is mirrored; save the photo the right way round, as others see you.
    ctx.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => {
      if (!b) return;
      setShot(b);
      setShotUrl(URL.createObjectURL(b));
    }, "image/jpeg", 0.88);
  };

  const keep = () => {
    if (!shot) return;
    attachFile(new File([shot], "camera-photo.jpg", { type: "image/jpeg" }));
    close();
  };

  const close = () => {
    stop();
    setCamOpen(false);
    setShot(null);
    setShotUrl(null);
  };

  const clear = () => {
    if (input.current) input.current.value = "";
    setPreview(null);
    setFileName("");
  };

  useEffect(() => {
    if (!camOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camOpen]);

  return (
    <div className="flex flex-col gap-3">
      {/* The real field the form submits; visually replaced by the two tiles below. */}
      <input ref={input} id={name} name={name} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} className="sr-only" tabIndex={-1} aria-hidden="true" />
      <input ref={fallback} type="file" accept="image/*" capture={facing} onChange={onPick} className="sr-only" tabIndex={-1} aria-hidden="true" />

      {preview ? (
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-paper p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
          <img src={preview} alt="Your chosen photo" className="size-24 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Photo ready</p>
            <p className="truncate text-[13px] text-ink-muted">{fileName}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => start()} className={buttonClass({ variant: "secondary", size: "sm" })}><RefreshCw aria-hidden="true" className="size-3.5" />Retake</button>
              <button type="button" onClick={() => input.current?.click()} className={buttonClass({ variant: "ghost", size: "sm" })}>Choose another</button>
              <button type="button" onClick={clear} className={buttonClass({ variant: "ghost", size: "sm" })}>Remove</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => input.current?.click()} className="group flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-paper p-5 text-center transition hover:-translate-y-0.5 hover:border-bone hover:bg-sand">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-sand text-brass transition group-hover:bg-ivory"><ImageUp aria-hidden="true" className="size-6" /></span>
            <span className="font-medium">Upload a photo</span>
            <span className="text-[13px] text-ink-muted">From your gallery · JPEG, PNG, WebP</span>
          </button>
          <button type="button" onClick={() => start()} className="group flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-paper p-5 text-center transition hover:-translate-y-0.5 hover:border-bone hover:bg-sand">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-sand text-brass transition group-hover:bg-ivory"><Camera aria-hidden="true" className="size-6" /></span>
            <span className="font-medium">Take a photo now</span>
            <span className="text-[13px] text-ink-muted">Use your camera · front-facing</span>
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {camOpen && (
        <div role="dialog" aria-modal="true" aria-label="Take a photo" className="fixed inset-0 z-[100] flex items-center justify-center bg-deep/90 p-4 backdrop-blur-sm">
          <div className="relative flex w-full max-w-md flex-col gap-4 rounded-[28px] border border-line bg-paper p-4 text-ink shadow-2xl">
            <div className="flex items-center justify-between px-1">
              <p className="font-display text-[24px]">{shot ? "Keep this photo?" : "Line up your face"}</p>
              <button type="button" onClick={close} aria-label="Close camera" className="inline-flex size-10 items-center justify-center rounded-full hover:bg-sand"><X aria-hidden="true" className="size-5" /></button>
            </div>
            <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-deep">
              {shotUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- local capture preview
                <img src={shotUrl} alt="Captured photo" className="size-full object-cover" />
              ) : (
                <>
                  <video ref={video} playsInline muted className={cx("size-full object-cover", facing === "user" && "-scale-x-100")} />
                  {/* Framing guide: head and shoulders, hairline visible */}
                  <svg aria-hidden="true" viewBox="0 0 300 400" className="pointer-events-none absolute inset-0 size-full">
                    <defs><mask id="cam-hole"><rect width="300" height="400" fill="white" /><ellipse cx="150" cy="175" rx="92" ry="122" fill="black" /></mask></defs>
                    <rect width="300" height="400" fill="rgb(11 12 8 / 0.45)" mask="url(#cam-hole)" />
                    <ellipse cx="150" cy="175" rx="92" ry="122" fill="none" stroke="#d8cfbc" strokeWidth="2" strokeDasharray="6 6" />
                  </svg>
                  <p className="absolute inset-x-0 bottom-3 text-center text-[13px] text-cream/90">Good light, hair visible, no hat</p>
                </>
              )}
            </div>
            {shot ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setShot(null); setShotUrl(null); }} className={buttonClass({ variant: "secondary" })}>Retake</button>
                <button type="button" onClick={keep} className={buttonClass({ variant: "gold" })}>Use photo</button>
              </div>
            ) : (
              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={() => { const next = facing === "user" ? "environment" : "user"; setFacing(next); void start(next); }}
                  aria-label="Switch camera"
                  className="inline-flex size-12 items-center justify-center rounded-full border border-line-strong hover:bg-sand"
                >
                  <SwitchCamera aria-hidden="true" className="size-5" />
                </button>
                <button type="button" onClick={capture} aria-label="Take photo" className="inline-flex size-[72px] items-center justify-center rounded-full border-4 border-bone bg-paper transition active:scale-95">
                  <span className="size-14 rounded-full bg-bone" />
                </button>
                <span className="size-12" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

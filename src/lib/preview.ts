import "server-only";

/**
 * "See it on me" previews: the customer's own photo, edited by Google Gemini's image model to show a
 * suggested haircut. Only runs when the customer ticks consent for that one preview; neither the
 * photo nor the preview is stored by Tonsor (the route returns the image straight to the browser).
 *
 * Env: GOOGLE_API_KEY (Gemini API key; use a paid-tier project so prompts aren't used to improve
 * Google's products), GEMINI_IMAGE_MODEL (optional override).
 */
const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const ENDPOINT = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

export const previewEnabled = () => Boolean(process.env.GOOGLE_API_KEY);
export const PREVIEW_PROVIDER = "Google Gemini";

export class PreviewError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

export type PreviewStyle = { name: string; details: string[] };

function prompt(style: PreviewStyle) {
  return [
    `Edit this photo so the person has this haircut: ${style.name}.`,
    ...style.details.map((d) => `- ${d}`),
    "Change only the hair (and the beard only if a beard detail is listed).",
    "Keep the same person: face, identity, skin tone, age, expression, glasses, clothing, pose, background and lighting stay exactly as they are.",
    "Photorealistic, like a real photo taken right after the haircut. No text, logos or watermarks.",
  ].join("\n");
}

type Part = { text?: string; inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string } };

export async function generateHaircutPreview(photo: { bytes: Uint8Array; mime: string }, style: PreviewStyle) {
  const key = process.env.GOOGLE_API_KEY;
  if (!key) throw new PreviewError("Previews aren’t switched on yet.", 503);

  let res: Response;
  try {
    res = await fetch(ENDPOINT(MODEL), {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt(style) }, { inline_data: { mime_type: photo.mime, data: Buffer.from(photo.bytes).toString("base64") } }],
          },
        ],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new PreviewError("The preview service didn’t answer in time. Try again in a minute.", 504);
  }

  if (!res.ok) {
    // Never echo the provider's body to the browser: it can carry request details.
    console.error("gemini preview failed", res.status, (await res.text()).slice(0, 500));
    if (res.status === 429) throw new PreviewError("Too many previews right now. Try again in a minute.", 429);
    throw new PreviewError("The preview couldn’t be made. Try again, or try another photo.");
  }

  const body = (await res.json()) as {
    candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  if (body.promptFeedback?.blockReason) throw new PreviewError("This photo can’t be used for a preview. Try a clear, front-facing photo of yourself.", 422);
  const parts = body.candidates?.[0]?.content?.parts ?? [];
  for (const p of parts) {
    if (p.inlineData?.data) return { mime: p.inlineData.mimeType || "image/png", data: p.inlineData.data };
    if (p.inline_data?.data) return { mime: p.inline_data.mime_type || "image/png", data: p.inline_data.data };
  }
  throw new PreviewError("No preview came back for this photo. Try a clear, front-facing photo of yourself.", 422);
}

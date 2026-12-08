import "server-only";
import type { z } from "zod";

/**
 * One way to ask Claude for structured output across the platform (V4 §16: AI assists, people decide).
 * Every caller has a rule-based fallback, so the product works with no key configured, and every
 * AI result is shown to a person for review before it is saved or sent.
 */
export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function aiParse<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  /** Data for the model; wrapped in <brief> tags so it is treated as data, not instructions. */
  brief: unknown;
  task: string;
  maxTokens?: number;
}): Promise<z.infer<S> | null> {
  if (!aiEnabled()) return null;
  try {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const { betaZodOutputFormat } = await import("@anthropic-ai/sdk/helpers/beta/zod");
    const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
    const response = await client.beta.messages.parse({
      model: process.env.PLATFORM_AI_MODEL ?? process.env.CONSULTATION_MODEL ?? "claude-opus-5-5",
      max_tokens: opts.maxTokens ?? 3000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: "low", format: betaZodOutputFormat(opts.schema) },
      messages: [{ role: "user", content: `${opts.task}\n\n<brief>${JSON.stringify(opts.brief)}</brief>` }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return null;
    return opts.schema.parse(response.parsed_output);
  } catch (e) {
    console.error("[ai] falling back to rules:", e instanceof Error ? e.message : e);
    return null;
  }
}

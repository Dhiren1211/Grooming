/**
 * Price labelling. The blueprint requires four amounts never be conflated:
 * AI/local estimate, published shop price, provider-confirmed quote and final
 * invoice (V4 §11, V3 §8.6). Every displayed price carries its kind.
 */

export type PriceModel = "fixed" | "from" | "range" | "quote" | "free";

export function formatMoney(minor: number, currency: string, locale = "en"): string {
  const digits = new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits ?? 2;
  // narrowSymbol shows local symbols customers recognise (e.g. "₩" rather than "KRW").
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(minor / 10 ** digits);
}

export function currencyDigits(currency: string): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

/** Parses a user-entered major-unit amount ("45" or "45.50") to minor units. */
export function parseMajor(input: string, currency: string): number | null {
  const cleaned = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,3})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 10 ** currencyDigits(currency));
}

export function toMajorString(minor: number | null, currency: string): string {
  if (minor == null) return "";
  return (minor / 10 ** currencyDigits(currency)).toString();
}

export function publishedPriceLabel(
  s: { price_model: PriceModel; price_min: number | null; price_max: number | null; currency: string },
  locale = "en",
): string {
  switch (s.price_model) {
    case "fixed":
      return formatMoney(s.price_min ?? 0, s.currency, locale);
    case "from":
      return `From ${formatMoney(s.price_min ?? 0, s.currency, locale)}`;
    case "range":
      return `${formatMoney(s.price_min ?? 0, s.currency, locale)} – ${formatMoney(s.price_max ?? 0, s.currency, locale)}`;
    case "quote":
      return "Quote on consultation";
    case "free":
      return "Free consultation";
  }
}

export const PRICE_KIND_LABEL = {
  estimate: "Local estimate",
  published: "Published price",
  quote: "Confirmed quote",
  final: "Final amount",
} as const;

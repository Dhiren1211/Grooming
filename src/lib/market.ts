/**
 * The pilot market (blueprint §39: start geographically concentrated). Everything city-specific
 * lives here, so a second market is a new entry rather than a search-and-replace.
 */
export const MARKET = {
  city: "Busan",
  country: "KR",
  countryName: "South Korea",
  timezone: "Asia/Seoul",
  currency: "KRW",
  locale: "en-KR",
  /** Map view when no position or area is chosen: central Busan. */
  center: { lat: 35.1631, lng: 129.0756 },
  zoom: 12,
  /** Neighbourhood centres for the area filter (search) and price estimates. */
  areas: {
    Seomyeon: { lat: 35.1578, lng: 129.0597 },
    Haeundae: { lat: 35.1631, lng: 129.1635 },
    Gwangalli: { lat: 35.1532, lng: 129.1187 },
    "Centum City": { lat: 35.1693, lng: 129.1316 },
    Nampo: { lat: 35.0979, lng: 129.0306 },
    Dongnae: { lat: 35.205, lng: 129.0784 },
    "Busan Univ.": { lat: 35.2315, lng: 129.0849 },
  } as Record<string, { lat: number; lng: number }>,
  /** Local payment methods shops can record at the counter. */
  paymentMethods: ["card", "cash", "kakaopay", "naverpay", "transfer"] as const,
} as const;

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  card: "Card",
  cash: "Cash",
  kakaopay: "Kakao Pay",
  naverpay: "Naver Pay",
  transfer: "Bank transfer",
  qr: "QR",
};

export const LANGUAGE_NAMES: Record<string, string> = {
  ko: "Korean",
  en: "English",
  ja: "Japanese",
  zh: "Chinese",
  ru: "Russian",
  vi: "Vietnamese",
  bn: "Bangla",
};

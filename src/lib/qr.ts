import qrcode from "qrcode-generator";

/** A QR code as an SVG path string (dark modules only), so it renders crisply at any size. */
export function qrSvg(text: string, opts: { dark?: string; light?: string; margin?: number } = {}) {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  const m = opts.margin ?? 4;
  const size = n + m * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img"><rect width="${size}" height="${size}" fill="${opts.light ?? "#fffbf4"}"/><path d="${d}" fill="${opts.dark ?? "#11120d"}"/></svg>`;
}

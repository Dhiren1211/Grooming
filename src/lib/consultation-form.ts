import { ConsultationInput } from "./consultation";

export function parseConsultationForm(fd: FormData) {
  const minutes = String(fd.get("stylingMinutes") ?? "");
  return ConsultationInput.safeParse({
    purpose: fd.get("purpose") ?? undefined,
    desiredImpression: String(fd.get("desiredImpression") ?? "").trim(),
    currentLength: String(fd.get("currentLength") ?? ""),
    desiredLength: String(fd.get("desiredLength") ?? ""),
    maintenance: String(fd.get("maintenance") ?? ""),
    stylingMinutes: minutes === "" ? null : Number(minutes),
    beard: String(fd.get("beard") ?? "").trim(),
    rulesText: String(fd.get("rulesText") ?? "").trim(),
    notes: String(fd.get("notes") ?? "").trim(),
  });
}

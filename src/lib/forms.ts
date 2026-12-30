import type { FormField, Locale } from "./types";

export type FieldErrors = Record<string, "required" | "invalid" | "tooLong">;
export type Answers = Record<string, unknown>;

const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== "" && v !== false);
export const isEmail = (v: string) => v.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/** Conditional fields count only while the field they depend on is itself visible. */
export function isVisible(field: FormField, fields: FormField[], answers: Answers, depth = 0): boolean {
  if (field.enabled === false) return false;
  if (!field.showIf?.field) return true;
  const parent = fields.find((f) => f.key === field.showIf!.field);
  if (!parent || depth > 5 || !isVisible(parent, fields, answers, depth + 1)) return false;
  const v = answers[parent.key];
  const values = Array.isArray(v) ? v.map(String) : [String(v ?? "")];
  return values.some((x) => field.showIf!.in.includes(x));
}

/** Shared by browser and server; the server result is the one that is stored. Unknown keys are dropped. */
export function validateAnswers(fields: FormField[], input: Answers): { answers: Answers; errors: FieldErrors } {
  const answers: Answers = {};
  const errors: FieldErrors = {};
  for (const f of fields) {
    if (f.type === "file" || !isVisible(f, fields, input)) continue;
    let v = input[f.key];
    if (typeof v === "string") v = v.trim();
    if (!filled(v)) {
      if (f.required) errors[f.key] = "required";
      continue;
    }
    const allowed = new Set(f.options?.map((o) => o.value));
    if (f.type === "multiselect") {
      if (!Array.isArray(v) || !v.every((x) => allowed.has(String(x)))) errors[f.key] = "invalid";
      else answers[f.key] = v.map(String);
      continue;
    }
    if (f.type === "checkbox") { answers[f.key] = true; continue; }
    if (typeof v !== "string" && typeof v !== "number") { errors[f.key] = "invalid"; continue; }
    const s = String(v);
    if (s.length > (f.type === "textarea" ? 5000 : 500)) errors[f.key] = "tooLong";
    else if (
      (f.type === "select" && !allowed.has(s)) ||
      (f.type === "email" && !isEmail(s)) ||
      (f.type === "url" && !/^https?:\/\/\S+\.\S+/i.test(s)) ||
      (f.type === "tel" && !/^\+?[\d\s()-]{6,20}$/.test(s)) ||
      (f.type === "number" && !(Number.isFinite(Number(s)) && Number(s) >= 0)) ||
      (f.type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))))
    ) errors[f.key] = "invalid";
    else answers[f.key] = f.type === "number" ? Number(s) : s;
  }
  return { answers, errors };
}

export const labelOf = (l: Partial<Record<Locale, string>> | undefined, locale: Locale, fallback = "") => l?.[locale] || fallback;

export function formatAnswer(f: FormField, v: unknown, locale: Locale): string {
  const opt = (x: unknown) => labelOf(f.options?.find((o) => o.value === String(x))?.label, locale, String(x));
  if (v === true) return "✓";
  return Array.isArray(v) ? v.map(opt).join(", ") : f.options ? opt(v) : String(v ?? "");
}
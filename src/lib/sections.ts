import { randomUUID } from "node:crypto";
import { z } from "zod";
import { cleanHtml, safeUrl } from "./sanitize";
import { LOCALES, SECTION_TYPES, type PageSection } from "./types";

const text = (n: number) => z.string().trim().max(n).optional();
const href = z.string().trim().max(300).optional().refine((v) => !v || Boolean(safeUrl(v)), "Link must start with / or https://");
const locText = z.object({ eyebrow: text(120), heading: text(240), body: text(6000), html: z.string().max(100_000).optional().transform((h) => (h ? cleanHtml(h) : h)), ctaLabel: text(60), cta2Label: text(60) });
const section = z.object({
  id: z.string().max(60).default(() => randomUUID()),
  type: z.enum(SECTION_TYPES), enabled: z.boolean(), layout: z.string().regex(/^[a-z-]{0,20}$/).optional(),
  media: z.array(z.uuid()).max(40).optional(), ctaHref: href, cta2Href: href,
  limit: z.coerce.number().int().min(1).max(50).optional(), featuredOnly: z.boolean().optional(),
  text: z.object(Object.fromEntries(LOCALES.map((l) => [l, locText.optional()]))),
});
/** Pages are data for predefined components: unknown types or keys never reach the renderer. */
export function cleanSections(input: unknown): PageSection[] {
  return z.array(section).max(40).parse(input) as PageSection[];
}
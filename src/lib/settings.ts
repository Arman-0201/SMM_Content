import "server-only";
import { z } from "zod";
import { db, schema } from "@/db";
import { cached } from "./cache";
import { LOCALES } from "./types";

const text = z.string().trim().max(500).default("");
const localized = z.object({ hy: text, ru: text, en: text }).prefault({});
const url = z.string().trim().max(300).regex(/^(https:\/\/\S+)?$/, "https://…").default("");

/** Every editable site setting. The admin form and validation are both derived from this. */
export const settingSchemas = {
  brand: z.object({ name: z.string().min(1).max(80).default("GOHAR ABROYAN"), tagline: localized, taglinePublished: z.boolean().default(false), portraitId: text }),
  site: z.object({ defaultLocale: z.enum(LOCALES).default("hy"), defaultTheme: z.enum(["system", "light", "dark"]).default("system") }),
  contact: z.object({ email: z.string().trim().max(200).default(""), phone: z.string().trim().max(40).default(""), location: localized }),
  social: z.object({ instagram: url, instagramReels: url, tiktok: url, facebook: url, linkedin: url, telegram: url }),
  booking: z.object({
    noticeHours: z.coerce.number().int().min(0).max(720).default(24), horizonDays: z.coerce.number().int().min(1).max(120).default(30),
    bufferMin: z.coerce.number().int().min(0).max(240).default(15), defaultDurationMin: z.coerce.number().int().min(10).max(480).default(45),
    expirePendingDays: z.coerce.number().int().min(0).max(365).default(30),
  }),
  payments: z.object({ offlineEnabled: z.boolean().default(false), offlineInstructions: localized, idramEnabled: z.boolean().default(false) }),
  seo: z.object({ title: localized, description: localized, ogImageId: text, indexing: z.boolean().default(true) }),
  tracking: z.object({ internal: z.boolean().default(true), ga4Id: z.string().regex(/^(G-[A-Z0-9]+)?$/, "G-XXXX").default(""), metaPixelId: z.string().regex(/^\d*$/, "0-9").default("") }),
} as const;
export type SettingKey = keyof typeof settingSchemas;
export type Settings = { [K in SettingKey]: z.infer<(typeof settingSchemas)[K]> };

export const getSettings = cached("settings", async (): Promise<Settings> => {
  const rows = new Map((await db.select().from(schema.settings)).map((r) => [r.key, r.value]));
  const entries = Object.entries(settingSchemas).map(([k, s]) => {
    const parsed = s.safeParse(rows.get(k) ?? {});
    return [k, parsed.success ? parsed.data : s.parse({})];
  });
  return Object.fromEntries(entries) as Settings;
});
export const LOCALES = ["hy", "ru", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { hy: "Հայերեն", ru: "Русский", en: "English" };
export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);
export type Localized = Partial<Record<Locale, string>>;

/* Forms */
export const FIELD_TYPES = ["text", "textarea", "email", "tel", "url", "number", "date", "select", "multiselect", "checkbox", "file"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export type FormOption = { value: string; label: Localized };
export type FormField = {
  key: string;
  type: FieldType;
  label: Localized;
  help?: Localized;
  required?: boolean;
  enabled?: boolean;
  options?: FormOption[];
  /** Show only when another field currently holds one of these values. */
  showIf?: { field: string; in: string[] };
};

/* Page builder */
export const SECTION_TYPES = [
  "hero", "text_image", "rich_text", "gallery", "video", "services", "packages", "portfolio", "reels",
  "courses", "formats", "experience", "achievements", "testimonials", "faq", "statistics", "blog", "cta", "contact_form", "brief_form",
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];
export type SectionText = {
  eyebrow?: string; heading?: string; body?: string; html?: string;
  ctaLabel?: string; cta2Label?: string;
};
export type PageSection = {
  id: string;
  type: SectionType;
  enabled: boolean;
  layout?: string;
  media?: string[];
  ctaHref?: string;
  cta2Href?: string;
  limit?: number;
  featuredOnly?: boolean;
  text: Partial<Record<Locale, SectionText>>;
};

/* Booking */
export const BOOKING_TYPES = [
  "smm_service", "reel", "partnership_consultation", "consultation",
  "individual_lesson", "group_course", "mentorship", "workshop",
] as const;
export type BookingType = (typeof BOOKING_TYPES)[number];
export const EDUCATION_TYPES = ["individual_lesson", "group_course", "mentorship", "workshop"] as const;
export type CourseKind = (typeof EDUCATION_TYPES)[number];

export const BOOKING_STATUSES = [
  "draft", "pending", "under_review", "info_requested", "approved", "rejected", "awaiting_payment", "partially_paid",
  "paid", "confirmed", "completed", "cancelled", "rescheduled", "expired",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

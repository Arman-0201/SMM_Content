import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { FormField, PageSection } from "@/lib/types";

const id = () => uuid("id").primaryKey().defaultRandom();
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () => ts("updated_at").notNull().defaultNow().$onUpdate(() => new Date());
const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });

/** Columns shared by every CMS-managed table. Human text lives in `translations`. */
const contentBase = () => ({
  id: id(),
  status: text("status").notNull().default("draft"), // draft | published | archived
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ───────────── Identity ───────────── */

export const roles = pgTable("roles", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  permissions: text("permissions").array().notNull().default(sql`'{}'::text[]`),
  system: boolean("system").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash"),
  roleId: uuid("role_id").notNull().references(() => roles.id),
  locale: text("locale").notNull().default("hy"),
  emailVerifiedAt: ts("email_verified_at"),
  disabled: boolean("disabled").notNull().default(false),
  lastLoginAt: ts("last_login_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const authTokens = pgTable("auth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(), // verify | reset
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(1),
  resetAt: ts("reset_at").notNull(),
});

/* ───────────── Localisation ───────────── */

/**
 * One row per (entity, locale). Polymorphic on purpose: ~25 content types share one
 * translation workflow. Rows are removed in the same transaction as their entity.
 */
export const translations = pgTable("translations", {
  id: id(),
  entity: text("entity").notNull(),
  entityId: uuid("entity_id").notNull(),
  locale: text("locale").notNull(),
  slug: text("slug"),
  status: text("status").notNull().default("draft"), // draft | review | published
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex("translations_entity_locale_uq").on(t.entity, t.entityId, t.locale),
  uniqueIndex("translations_slug_uq").on(t.entity, t.locale, t.slug),
]);

/* ───────────── Media ───────────── */

export const mediaFolders = pgTable("media_folders", { ...contentBase(), name: text("name").notNull() });

export const media = pgTable("media", {
  id: id(),
  folderId: uuid("folder_id").references(() => mediaFolders.id, { onDelete: "set null" }),
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  storageKey: text("storage_key").notNull(),
  driver: text("driver").notNull(), // local | blob
  visibility: text("visibility").notNull().default("public"), // public | private
  alt: jsonb("alt").$type<Record<string, string>>().notNull().default({}),
  uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("media_created_idx").on(t.createdAt)]);

const mediaRef = (name: string) => uuid(name).references(() => media.id, { onDelete: "set null" });

/* ───────────── Site & pages ───────────── */

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: updatedAt(),
});

export const pages = pgTable("pages", {
  ...contentBase(),
  key: text("key").notNull().unique(),
  system: boolean("system").notNull().default(false),
  /** Working copy edited in the builder; the public site only reads `live`. */
  draft: jsonb("draft").$type<PageSection[]>().notNull().default([]),
  live: jsonb("live").$type<PageSection[]>().notNull().default([]),
  publishedAt: ts("published_at"),
});

export const navItems = pgTable("nav_items", {
  ...contentBase(),
  location: text("location").notNull().default("header"), // header | footer
  href: text("href").notNull(),
});

export const redirects = pgTable("redirects", {
  ...contentBase(),
  fromPath: text("from_path").notNull().unique(),
  toPath: text("to_path").notNull(),
  permanent: boolean("permanent").notNull().default(true),
});

/* ───────────── Forms ───────────── */

export const forms = pgTable("forms", {
  ...contentBase(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  fields: jsonb("fields").$type<FormField[]>().notNull().default([]),
});

/* ───────────── Services ───────────── */

export const serviceCategories = pgTable("service_categories", { ...contentBase() });

const pricing = () => ({
  priceMode: text("price_mode").notNull().default("quote"), // fixed | from | quote | custom | hidden
  price: money("price"),
  currency: text("currency").notNull().default("AMD"),
});

export const services = pgTable("services", {
  ...contentBase(),
  ...pricing(),
  categoryId: uuid("category_id").references(() => serviceCategories.id, { onDelete: "set null" }),
  coverId: mediaRef("cover_id"),
  bookingType: text("booking_type").notNull().default("smm_service"),
  formId: uuid("form_id").references(() => forms.id, { onDelete: "set null" }),
  durationMin: integer("duration_min"),
  autoConfirm: boolean("auto_confirm").notNull().default(false),
  featured: boolean("featured").notNull().default(false),
});

export const packages = pgTable("packages", {
  ...contentBase(),
  ...pricing(),
  serviceId: uuid("service_id").notNull().references(() => services.id, { onDelete: "cascade" }),
  formId: uuid("form_id").references(() => forms.id, { onDelete: "set null" }),
  custom: boolean("custom").notNull().default(false),
  available: boolean("available").notNull().default(true),
  featured: boolean("featured").notNull().default(false),
});

/* ───────────── Portfolio & trust ───────────── */

export const projectCategories = pgTable("project_categories", { ...contentBase() });

export const projects = pgTable("projects", {
  ...contentBase(),
  categoryId: uuid("category_id").references(() => projectCategories.id, { onDelete: "set null" }),
  coverId: mediaRef("cover_id"),
  videoId: mediaRef("video_id"),
  gallery: uuid("gallery").array().notNull().default(sql`'{}'::uuid[]`),
  isReel: boolean("is_reel").notNull().default(false),
  platform: text("platform"),
  externalUrl: text("external_url"),
  resultsVerified: boolean("results_verified").notNull().default(false),
  featured: boolean("featured").notNull().default(false),
  date: ts("date"),
});

export const testimonials = pgTable("testimonials", {
  ...contentBase(),
  photoId: mediaRef("photo_id"),
  rating: integer("rating"),
  source: text("source"),
  education: boolean("education").notNull().default(false),
  featured: boolean("featured").notNull().default(false),
});

export const faqCategories = pgTable("faq_categories", { ...contentBase() });
export const faqs = pgTable("faqs", {
  ...contentBase(),
  categoryId: uuid("category_id").references(() => faqCategories.id, { onDelete: "set null" }),
  featured: boolean("featured").notNull().default(false),
});

export const experiences = pgTable("experiences", {
  ...contentBase(),
  startDate: ts("start_date"),
  endDate: ts("end_date"),
});
export const achievements = pgTable("achievements", { ...contentBase(), imageId: mediaRef("image_id"), date: ts("date") });
export const statistics = pgTable("statistics", { ...contentBase(), value: text("value").notNull(), source: text("source").notNull() });

/* ───────────── Blog ───────────── */

export const articleCategories = pgTable("article_categories", { ...contentBase() });
export const tags = pgTable("tags", { ...contentBase() });
export const articles = pgTable("articles", {
  ...contentBase(),
  categoryId: uuid("category_id").references(() => articleCategories.id, { onDelete: "set null" }),
  coverId: mediaRef("cover_id"),
  authorName: text("author_name").notNull().default("Gohar Abroyan"),
  featured: boolean("featured").notNull().default(false),
  publishAt: ts("publish_at"),
});
export const articleTags = pgTable("article_tags", {
  articleId: uuid("article_id").notNull().references(() => articles.id, { onDelete: "cascade" }),
  tagId: uuid("tag_id").notNull().references(() => tags.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.articleId, t.tagId] })]);

/* ───────────── Education ───────────── */

/** `kind` separates the four confirmed formats; they share curriculum, cohorts and enrolment. */
export const courses = pgTable("courses", {
  ...contentBase(),
  ...pricing(),
  kind: text("kind").notNull().default("group_course"), // individual_lesson | group_course | mentorship | workshop
  coverId: mediaRef("cover_id"),
  gallery: uuid("gallery").array().notNull().default(sql`'{}'::uuid[]`),
  delivery: text("delivery").notNull().default("both"), // online | offline | both
  durationMin: integer("duration_min"),
  deposit: money("deposit"),
  teachingLanguages: text("teaching_languages").array().notNull().default(sql`'{}'::text[]`),
  individual: boolean("individual").notNull().default(false),
  enrollmentOpen: boolean("enrollment_open").notNull().default(true),
  certificateEligible: boolean("certificate_eligible").notNull().default(false),
  minAttendance: integer("min_attendance").notNull().default(0),
  formId: uuid("form_id").references(() => forms.id, { onDelete: "set null" }),
  featured: boolean("featured").notNull().default(false),
});

export const cohorts = pgTable("cohorts", {
  ...contentBase(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  startsAt: ts("starts_at"),
  endsAt: ts("ends_at"),
  enrollmentDeadline: ts("enrollment_deadline"),
  capacity: integer("capacity").notNull().default(10),
  location: text("location"),
});

export const courseModules = pgTable("course_modules", {
  ...contentBase(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
});
export const lessons = pgTable("lessons", {
  ...contentBase(),
  moduleId: uuid("module_id").notNull().references(() => courseModules.id, { onDelete: "cascade" }),
  durationMin: integer("duration_min"),
  videoUrl: text("video_url"),
});

export const classSessions = pgTable("class_sessions", {
  ...contentBase(),
  cohortId: uuid("cohort_id").notNull().references(() => cohorts.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  startsAt: ts("starts_at").notNull(),
  durationMin: integer("duration_min").notNull().default(60),
  location: text("location"),
  meetingUrl: text("meeting_url"),
}, (t) => [index("class_sessions_start_idx").on(t.startsAt)]);

export const materials = pgTable("materials", {
  ...contentBase(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
  lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  mediaId: mediaRef("media_id"),
  url: text("url"),
  downloadable: boolean("downloadable").notNull().default(true),
});

export const announcements = pgTable("announcements", {
  ...contentBase(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "cascade" }),
});

/* ───────────── CRM & booking ───────────── */

export const customers = pgTable("customers", {
  id: id(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  company: text("company"),
  preferredContact: text("preferred_contact"),
  category: text("category"),
  locale: text("locale").notNull().default("hy"),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const leads = pgTable("leads", {
  id: id(),
  kind: text("kind").notNull(), // contact | brief
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("new"), // new | in_progress | won | lost | archived
  category: text("category"),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
  fields: jsonb("fields").$type<FormField[]>().notNull().default([]),
  locale: text("locale").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("leads_status_idx").on(t.kind, t.status), index("leads_created_idx").on(t.createdAt)]);

export const bookings = pgTable("bookings", {
  id: id(),
  reference: text("reference").notNull().unique(),
  publicToken: text("public_token").notNull().unique(),
  type: text("type").notNull(),
  status: text("status").notNull().default("pending"),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
  packageId: uuid("package_id").references(() => packages.id, { onDelete: "set null" }),
  courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "set null" }),
  /** Name at submission time, so history survives later edits. */
  subject: text("subject").notNull(),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
  fields: jsonb("fields").$type<FormField[]>().notNull().default([]),
  startsAt: ts("starts_at"),
  endsAt: ts("ends_at"),
  /** When true the DB exclusion constraint forbids any overlapping row (see migration 0001). */
  blocksCalendar: boolean("blocks_calendar").notNull().default(false),
  priceTotal: money("price_total"),
  deposit: money("deposit"),
  currency: text("currency").notNull().default("AMD"),
  locale: text("locale").notNull(),
  reminderSentAt: ts("reminder_sent_at"),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index("bookings_status_idx").on(t.status),
  index("bookings_starts_idx").on(t.startsAt),
  index("bookings_customer_idx").on(t.customerId),
]);

/** Status changes, customer replies and internal notes, in one timeline. */
export const activity = pgTable("activity", {
  id: id(),
  bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "cascade" }),
  leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // status | note | message_in | message_out
  internal: boolean("internal").notNull().default(true),
  body: text("body").notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("activity_booking_idx").on(t.bookingId), index("activity_lead_idx").on(t.leadId), index("activity_customer_idx").on(t.customerId)]);

export const payments = pgTable("payments", {
  id: id(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(), // manual | idram
  status: text("status").notNull().default("pending"), // pending | paid | failed | refunded
  amount: money("amount").notNull(),
  currency: text("currency").notNull().default("AMD"),
  billNo: text("bill_no").notNull().unique(),
  transactionRef: text("transaction_ref"),
  confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
  paidAt: ts("paid_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("payments_booking_idx").on(t.bookingId)]);

export const availabilityRules = pgTable("availability_rules", {
  ...contentBase(),
  weekday: integer("weekday").notNull(), // 0 = Sunday
  startTime: text("start_time").notNull(), // HH:MM
  endTime: text("end_time").notNull(),
  bookingType: text("booking_type"), // null = every type
});
export const availabilityExceptions = pgTable("availability_exceptions", {
  ...contentBase(),
  date: text("date").notNull(), // YYYY-MM-DD in the business timezone
  closed: boolean("closed").notNull().default(true),
  startTime: text("start_time"),
  endTime: text("end_time"),
  note: text("note"),
});

/* ───────────── Students ───────────── */

export const enrollments = pgTable("enrollments", {
  id: id(),
  bookingId: uuid("booking_id").notNull().unique().references(() => bookings.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending"), // pending | active | completed | cancelled
  completedAt: ts("completed_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("enrollments_user_idx").on(t.userId), index("enrollments_course_idx").on(t.courseId, t.cohortId)]);

export const progressNotes = pgTable("progress_notes", {
  id: id(),
  enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  shared: boolean("shared").notNull().default(false),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const attendance = pgTable("attendance", {
  sessionId: uuid("session_id").notNull().references(() => classSessions.id, { onDelete: "cascade" }),
  enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id, { onDelete: "cascade" }),
  present: boolean("present").notNull(),
}, (t) => [primaryKey({ columns: [t.sessionId, t.enrollmentId] })]);

export const certificateTemplates = pgTable("certificate_templates", {
  ...contentBase(),
  name: text("name").notNull(),
  signatory: text("signatory").notNull().default("Gohar Abroyan"),
  dark: boolean("dark").notNull().default(false),
});

export const certificates = pgTable("certificates", {
  id: id(),
  code: text("code").notNull().unique(),
  enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id, { onDelete: "cascade" }),
  templateId: uuid("template_id").references(() => certificateTemplates.id, { onDelete: "set null" }),
  studentName: text("student_name").notNull(),
  courseTitle: text("course_title").notNull(),
  locale: text("locale").notNull().default("hy"),
  issuedAt: ts("issued_at").notNull().defaultNow(),
  revokedAt: ts("revoked_at"),
  revokeReason: text("revoke_reason"),
});

/* ───────────── Messaging, analytics, audit ───────────── */

export const emailTemplates = pgTable("email_templates", { ...contentBase(), key: text("key").notNull().unique() });

export const notifications = pgTable("notifications", {
  id: id(),
  template: text("template").notNull(),
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull(), // sent | failed | not_configured
  error: text("error"),
  bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "cascade" }),
  sentAt: ts("sent_at"),
  createdAt: createdAt(),
}, (t) => [index("notifications_created_idx").on(t.createdAt)]);

export const events = pgTable("events", {
  id: id(),
  name: text("name").notNull(),
  path: text("path").notNull(),
  locale: text("locale"),
  createdAt: createdAt(),
}, (t) => [index("events_name_idx").on(t.name, t.createdAt)]);

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  detail: text("detail"),
  createdAt: createdAt(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);

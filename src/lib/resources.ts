import "server-only";
import type { PgTable } from "drizzle-orm/pg-core";
import { schema as s } from "@/db";
import type { Module } from "./permissions";
import { BOOKING_TYPES } from "./types";

export type Field = {
  name: string; label: string;
  type: "text" | "textarea" | "rich" | "lines" | "number" | "bool" | "select" | "date" | "datetime" | "media" | "gallery" | "relation" | "tags" | "formFields" | "url";
  /** Stored per language in `translations.data`. */
  t?: boolean;
  required?: boolean; options?: string[]; relation?: string; help?: string; accept?: "image" | "video" | "any"; max?: number;
};
export type Resource = {
  key: string; label: string; table: PgTable; entity: string; module: Module; fields: Field[]; title: string;
  slug?: boolean; path?: string; fixed?: Record<string, unknown>; noCreate?: boolean;
};

const f = (name: string, label: string, type: Field["type"] = "text", o: Partial<Field> = {}): Field => ({ name, label, type, ...o });
const t = (name: string, label: string, type: Field["type"] = "text", o: Partial<Field> = {}): Field => ({ name, label, type, t: true, ...o });
const title = t("title", "Title", "text", { required: true, max: 200 });
const featured = f("featured", "Featured", "bool");
const seo = [t("seoTitle", "SEO title", "text", { max: 70 }), t("seoDescription", "SEO description", "textarea", { max: 170 })];
const pricing = [
  f("priceMode", "Pricing model", "select", { options: ["fixed", "from", "quote", "custom", "hidden"], required: true }),
  f("price", "Price", "number", { help: "Used by the Fixed and Starting-from models" }),
  f("currency", "Currency", "select", { options: ["AMD", "USD", "EUR", "RUB"], required: true }),
];
const formRef = f("formId", "Request form", "relation", { relation: "forms", help: "Empty = default form for this type" });
const cover = f("coverId", "Cover image", "media", { accept: "image" });

const def = (key: string, label: string, table: PgTable, module: Module, fields: Field[], o: Partial<Resource> = {}): Resource =>
  ({ key, label, table, entity: o.entity ?? key, module, fields, title: "title", ...o });

const courseFields: Field[] = [
  title, t("summary", "Short description", "textarea", { max: 400 }), t("description", "Full description", "rich"),
  cover, f("gallery", "Gallery", "gallery"),
  t("objectives", "Learning objectives", "lines"), t("audience", "Target audience", "lines"), t("requirements", "Requirements", "lines"),
  t("schedule", "Duration and schedule", "textarea", { max: 600 }),
  f("delivery", "Delivery format", "select", { options: ["online", "offline", "both"], required: true }),
  f("durationMin", "Session length (minutes)", "number"),
  ...pricing, f("deposit", "Deposit", "number", { help: "Empty = full payment" }),
  f("enrollmentOpen", "Enrollment open", "bool"),
  f("certificateEligible", "Certificate available", "bool"), f("minAttendance", "Minimum attendance for certificate, %", "number"),
  formRef, featured, ...seo,
];
const course = (key: string, label: string, kind: string, extra: Field[] = []) =>
  def(key, label, s.courses, "education", [...courseFields, ...extra], { entity: "courses", slug: true, path: "education", fixed: { kind } });
const allCourses = f("courseId", "Course", "relation", { relation: "allCourses", required: true });

const serviceFields: Field[] = [
  title, t("summary", "Short description", "textarea", { max: 400 }), t("description", "Full description", "rich"), t("includes", "What is included", "lines"),
  f("categoryId", "Category", "relation", { relation: "serviceCategories" }), cover, ...pricing, formRef,
  f("durationMin", "Appointment length (minutes)", "number", { help: "For consultations" }),
  f("autoConfirm", "Confirm automatically without review", "bool"), featured, ...seo,
];

export const RESOURCES: Record<string, Resource> = Object.fromEntries([
  def("services", "Services", s.services, "content", [...serviceFields, f("bookingType", "Booking type", "select", { options: BOOKING_TYPES.slice(0, 4) as unknown as string[], required: true })], { slug: true, path: "services" }),
  // Focused views of the same table for the two dedicated business lines.
  def("partnership", "Business partnership", s.services, "content", serviceFields, { entity: "services", slug: true, path: "services", fixed: { bookingType: "partnership_consultation" } }),
  def("reelServices", "Reel services", s.services, "content", serviceFields, { entity: "services", slug: true, path: "services", fixed: { bookingType: "reel" } }),
  def("serviceCategories", "Service categories", s.serviceCategories, "content", [title, t("description", "Description", "textarea")]),
  def("packages", "Service packages", s.packages, "content", [
    title, t("summary", "Short description", "textarea", { max: 400 }), t("includes", "What is included", "lines"), t("addons", "Optional add-ons", "lines"),
    f("serviceId", "Service", "relation", { relation: "services", required: true }), ...pricing, f("custom", "Custom package", "bool"), f("available", "Available", "bool"), formRef, featured,
  ]),
  def("projects", "Portfolio", s.projects, "content", [
    title, t("summary", "Short description", "textarea", { max: 400 }), t("description", "Full description", "rich"), t("servicesProvided", "Services provided", "lines"),
    f("categoryId", "Category", "relation", { relation: "projectCategories" }), cover, f("videoId", "Video", "media", { accept: "video" }), f("gallery", "Gallery", "gallery"),
    f("isReel", "Show in the Reels section", "bool"), f("platform", "Platform", "select", { options: ["instagram", "tiktok", "facebook", "linkedin", "telegram"] }), f("externalUrl", "Link to the original post", "url"),
    f("date", "Date", "date"), t("results", "Results and statistics", "lines"), f("resultsVerified", "I confirm these results are real", "bool", { help: "Results stay hidden until this is on" }), featured, ...seo,
  ], { slug: true, path: "portfolio" }),
  def("projectCategories", "Portfolio categories", s.projectCategories, "content", [title]),
  def("experiences", "Experience", s.experiences, "content", [title, t("place", "Place"), t("description", "Description", "textarea"), f("startDate", "Start date", "date"), f("endDate", "End date", "date", { help: "Empty = present" })]),
  def("achievements", "Achievements", s.achievements, "content", [title, t("description", "Description", "textarea"), f("imageId", "Image", "media", { accept: "image" }), f("date", "Date", "date")]),
  def("statistics", "Statistics", s.statistics, "content", [t("title", "Label", "text", { required: true }), f("value", "Value", "text", { required: true, max: 20 }), f("source", "Where this number comes from", "text", { required: true, help: "Internal. Required so that only real numbers are published" })]),
  def("testimonials", "Testimonials", s.testimonials, "content", [
    t("title", "Client name", "text", { required: true }), t("role", "Company or role"), t("text", "Text", "textarea", { required: true, max: 2000 }),
    f("photoId", "Photo", "media", { accept: "image" }), f("rating", "Rating (1–5)", "number"), f("source", "Source", "text", { help: "Where the client wrote this" }), f("education", "From a student", "bool"), featured,
  ]),
  def("faqs", "FAQ", s.faqs, "content", [t("title", "Question", "text", { required: true, max: 300 }), t("answer", "Answer", "textarea", { required: true, max: 3000 }), f("categoryId", "Category", "relation", { relation: "faqCategories" }), featured]),
  def("faqCategories", "FAQ categories", s.faqCategories, "content", [title]),
  def("articles", "Blog", s.articles, "content", [
    title, t("excerpt", "Excerpt", "textarea", { max: 400 }), t("content", "Content", "rich"), cover, f("categoryId", "Category", "relation", { relation: "articleCategories" }), f("tags", "Tags", "tags", { relation: "tags" }),
    f("authorName", "Author", "text", { required: true }), f("publishAt", "Publish at", "datetime", { help: "A future time schedules the article" }), featured, ...seo,
  ], { slug: true, path: "blog" }),
  def("articleCategories", "Blog categories", s.articleCategories, "content", [title], { slug: true }),
  def("tags", "Tags", s.tags, "content", [title]),
  def("navItems", "Navigation", s.navItems, "content", [t("title", "Label", "text", { required: true, max: 40 }), f("href", "Path", "text", { required: true, help: "For example /services, without the language" }), f("location", "Location", "select", { options: ["header", "footer"], required: true })]),
  course("courses", "Courses", "group_course"),
  course("workshops", "Workshops", "workshop"),
  course("mentorships", "Mentorship", "mentorship", [f("individual", "Individual format", "bool")]),
  course("individualLessons", "Individual lessons", "individual_lesson"),
  def("allCourses", "All programs", s.courses, "education", [title], { entity: "courses" }),
  def("cohorts", "Groups and dates", s.cohorts, "education", [
    f("name", "Name", "text", { required: true }), allCourses, f("startsAt", "Starts", "datetime"), f("endsAt", "Ends", "datetime"), f("enrollmentDeadline", "Enrollment deadline", "datetime"),
    f("capacity", "Capacity", "number", { required: true }), f("location", "Location"),
  ], { title: "name" }),
  def("classSessions", "Class schedule", s.classSessions, "education", [
    f("title", "Title", "text", { required: true }), f("cohortId", "Group", "relation", { relation: "cohorts", required: true }), f("startsAt", "Starts", "datetime", { required: true }), f("durationMin", "Length (minutes)", "number", { required: true }),
    f("location", "Location"), f("meetingUrl", "Online meeting link", "url"),
  ]),
  def("courseModules", "Course modules", s.courseModules, "education", [title, t("description", "Description", "textarea"), allCourses]),
  def("lessons", "Lessons", s.lessons, "education", [title, t("content", "Lesson content", "rich", { help: "Visible to enrolled students only" }), f("moduleId", "Module", "relation", { relation: "courseModules", required: true }), f("durationMin", "Length (minutes)", "number"), f("videoUrl", "Video link", "url")]),
  def("materials", "Learning materials", s.materials, "education", [
    title, t("description", "Description", "textarea"), allCourses, f("cohortId", "Group", "relation", { relation: "cohorts", help: "Empty = everyone in the course" }), f("lessonId", "Lesson", "relation", { relation: "lessons" }),
    f("mediaId", "File", "media", { accept: "any", help: "Attaching a file here makes it private" }), f("url", "Link", "url"), f("downloadable", "Allow download", "bool"),
  ]),
  def("announcements", "Announcements", s.announcements, "education", [title, t("body", "Text", "textarea", { required: true, max: 3000 }), allCourses, f("cohortId", "Group", "relation", { relation: "cohorts", help: "Empty = everyone in the course" })]),
  def("certificateTemplates", "Certificate templates", s.certificateTemplates, "education", [f("name", "Name", "text", { required: true }), t("heading", "Heading", "text", { required: true }), t("body", "Text", "textarea", { required: true, max: 300 }), f("signatory", "Signed by", "text", { required: true }), f("dark", "Dark design", "bool")], { title: "name" }),
  def("forms", "Forms", s.forms, "content", [f("name", "Name", "text", { required: true }), f("key", "Key", "text", { required: true, help: "Default forms are found by key. Do not rename them" }), f("fields", "Fields", "formFields")], { title: "name" }),
  def("availabilityRules", "Working hours", s.availabilityRules, "bookings", [
    f("weekday", "Weekday", "select", { options: ["1", "2", "3", "4", "5", "6", "0"], required: true }), f("startTime", "From (HH:MM)", "text", { required: true }), f("endTime", "To (HH:MM)", "text", { required: true }),
    f("bookingType", "Only for", "select", { options: ["consultation", "partnership_consultation", "individual_lesson"], help: "Empty = all types" }),
  ], { title: "startTime" }),
  def("availabilityExceptions", "Days off and exceptions", s.availabilityExceptions, "bookings", [f("date", "Date (YYYY-MM-DD)", "text", { required: true }), f("closed", "Closed all day", "bool"), f("startTime", "From (HH:MM)"), f("endTime", "To (HH:MM)"), f("note", "Note")], { title: "date" }),
  def("emailTemplates", "Email templates", s.emailTemplates, "settings", [f("key", "Key", "text", { required: true }), t("subject", "Subject", "text", { required: true }), t("body", "Text", "textarea", { required: true, max: 5000, help: "Variables: {{name}} {{subject}} {{reference}} {{date}} {{amount}} {{message}} {{link}}" })], { title: "key", noCreate: true }),
  def("redirects", "Redirects", s.redirects, "seo", [f("fromPath", "From path", "text", { required: true }), f("toPath", "To", "text", { required: true }), f("permanent", "Permanent", "bool")], { title: "fromPath" }),
  def("mediaFolders", "Media folders", s.mediaFolders, "media", [f("name", "Name", "text", { required: true })], { title: "name" }),
].map((r) => [r.key, r]));
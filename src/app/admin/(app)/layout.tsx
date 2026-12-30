import { and, count, eq, inArray } from "drizzle-orm";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/actions";
import { Shell, type NavGroup } from "@/components/admin/ui";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import type { Permission } from "@/lib/permissions";
import { RESOURCES } from "@/lib/resources";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, a, can } = await adminPage();
  const [[b], [l]] = await Promise.all([
    can("bookings.read") ? db.select({ n: count() }).from(s.bookings).where(and(eq(s.bookings.archived, false), inArray(s.bookings.status, ["pending", "under_review"]))) : [{ n: 0 }],
    can("crm.read") ? db.select({ n: count() }).from(s.leads).where(eq(s.leads.status, "new")) : [{ n: 0 }],
  ]);
  const r = (key: string) => (can(`${RESOURCES[key].module}.read`) ? [{ href: `/admin/c/${key}`, label: RESOURCES[key].label }] : []);
  const p = (perm: Permission, href: string, label: string, n?: number) => (can(perm) ? [{ href, label, count: n }] : []);
  const groups: NavGroup[] = [
    { label: "Requests", items: [{ href: "/admin", label: "Dashboard" }, ...p("bookings.read", "/admin/bookings", "Bookings", b.n), ...p("bookings.read", "/admin/calendar", "Calendar"), ...p("crm.read", "/admin/leads", "Leads", l.n), ...p("crm.read", "/admin/leads?kind=brief", "Business briefs"), ...p("crm.read", "/admin/leads?kind=contact", "Contact inquiries"), ...p("crm.read", "/admin/customers", "Customers"), ...r("availabilityRules"), ...r("availabilityExceptions")] },
    { label: "Services & work", items: [...r("services"), ...r("serviceCategories"), ...r("packages"), ...r("partnership"), ...r("reelServices"), ...r("projects"), ...r("projectCategories"), ...r("forms")] },
    { label: "Website", items: [...p("content.read", "/admin/pages", "Pages"), ...r("navItems"), ...p("media.read", "/admin/media", "Media library"), ...r("mediaFolders"), ...r("experiences"), ...r("achievements"), ...r("statistics"), ...r("testimonials"), ...r("faqs"), ...r("faqCategories"), ...r("articles"), ...r("articleCategories"), ...r("tags")] },
    { label: "Education", items: [...r("courses"), ...r("workshops"), ...r("mentorships"), ...r("individualLessons"), ...r("cohorts"), ...r("classSessions"), ...r("courseModules"), ...r("lessons"), ...r("materials"), ...r("announcements"), ...p("education.read", "/admin/students", "Students"), ...p("education.read", "/admin/enrollments", "Enrollments"), ...p("education.read", "/admin/certificates", "Certificates"), ...r("certificateTemplates")] },
    { label: "System", items: [...p("content.read", "/admin/translations", "Languages and translations"), ...p("seo.read", "/admin/seo", "SEO"), ...r("redirects"), ...p("analytics.read", "/admin/analytics", "Analytics"), ...p("settings.read", "/admin/notifications", "Notifications"), ...r("emailTemplates"), ...p("settings.read", "/admin/settings", "Website settings"), ...p("settings.read", "/admin/branding", "Theme and branding"), ...p("settings.read", "/admin/integrations", "Integrations"), ...p("users.read", "/admin/users", "Users"), ...p("users.read", "/admin/roles", "Roles and permissions"), ...p("audit.read", "/admin/audit", "Audit log")] },
  ].filter((g) => g.items.length);
  return <Shell groups={groups} user={`${user.name} · ${user.roleName}`} logout={<form action={logoutAction}><input type="hidden" name="to" value="admin" /><button className="btn quiet sm">{a("Log out")}</button></form>}>{children}</Shell>;
}

export const MODULES = ["content", "media", "bookings", "crm", "education", "payments", "seo", "analytics", "settings", "users", "audit"] as const;
export type Module = (typeof MODULES)[number];
export type Permission = `${Module}.${"read" | "write"}`;
export const ALL_PERMISSIONS = MODULES.flatMap((m) => [`${m}.read`, `${m}.write`] as Permission[]);

export type Principal = { roleKey: string; permissions: string[] };
export const can = (u: Principal | null | undefined, p: Permission) => {
  if (!u || u.roleKey === "student") return false;
  if (u.roleKey === "super_admin" || u.permissions.includes(p)) return true;
  // Write access implies read access.
  return p.endsWith(".read") && u.permissions.includes(p.replace(".read", ".write"));
};
export const isStaff = (u: Principal | null | undefined) => Boolean(u && u.roleKey !== "student");

const rw = (...m: Module[]) => m.flatMap((x) => [`${x}.read`, `${x}.write`]);
export const DEFAULT_ROLES = [
  { key: "super_admin", name: "Super Admin", permissions: ALL_PERMISSIONS as string[] },
  { key: "admin", name: "Admin", permissions: [...rw("content", "media", "bookings", "crm", "education", "payments", "seo", "analytics", "settings"), "users.read", "audit.read"] },
  { key: "content_manager", name: "Content Manager", permissions: [...rw("content", "media", "seo"), "analytics.read"] },
  { key: "booking_manager", name: "Booking Manager", permissions: [...rw("bookings", "crm", "payments")] },
  { key: "education_manager", name: "Education Manager", permissions: [...rw("education", "media"), "bookings.read"] },
  { key: "student", name: "Student", permissions: [] as string[] },
];
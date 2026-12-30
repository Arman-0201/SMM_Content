export const siteUrl = () =>
  (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");

export function appSecret() {
  const s = process.env.APP_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.VERCEL) throw new Error("APP_SECRET must be set to at least 32 characters");
  return "local-development-only-secret-not-for-production";
}

/** Truthful integration state shown in Admin → Integrations and /api/health. */
export const integrations = () => ({
  database: process.env.DATABASE_URL ? "postgres" : "pglite",
  storage: process.env.BLOB_READ_WRITE_TOKEN ? "blob" : "local",
  email: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  adminEmail: Boolean(process.env.ADMIN_NOTIFY_EMAIL),
  idram: Boolean(process.env.IDRAM_REC_ACCOUNT && process.env.IDRAM_SECRET_KEY),
  cron: Boolean(process.env.CRON_SECRET),
  siteUrl: Boolean(process.env.SITE_URL),
});
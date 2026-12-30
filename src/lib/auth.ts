import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { db, schema, type Tx } from "@/db";
export { hashPassword, verifyPassword } from "./password";
import { siteUrl } from "./env";
import { can, isStaff, type Permission } from "./permissions";

const { users, roles, sessions, authTokens } = schema;
const COOKIE = "ga_session";
const SESSION_DAYS = 14;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function createSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ tokenHash: sha256(token), userId, expiresAt });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: siteUrl().startsWith("https://"), path: "/", expires: expiresAt });
}
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.delete(COOKIE);
}

export const getUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db.select({
    id: users.id, email: users.email, name: users.name, phone: users.phone, locale: users.locale,
    verified: users.emailVerifiedAt, roleKey: roles.key, roleName: roles.name, permissions: roles.permissions,
  }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date()), eq(users.disabled, false)));
  return row ?? null;
});
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

export class Forbidden extends Error {
  constructor() { super("You do not have permission to do this."); }
}
/** Server actions and route handlers: throws. */
export async function assertPerm(p: Permission) {
  const u = await getUser();
  if (!can(u, p)) throw new Forbidden();
  return u!;
}
/** Pages: redirects. */
export async function requireStaff(p?: Permission) {
  const u = await getUser();
  if (!u) redirect("/admin/login");
  if (!isStaff(u)) redirect("/");
  if (p && !can(u, p)) redirect("/admin?denied=1");
  return u;
}

export async function issueToken(userId: string, purpose: "verify" | "reset", hours: number, tx: Tx | typeof db = db) {
  const token = newToken();
  await tx.insert(authTokens).values({ tokenHash: sha256(token), userId, purpose, expiresAt: new Date(Date.now() + hours * 36e5) });
  return token;
}
/** Looks a token up without using it. */
export async function peekToken(token: string, purpose: "verify" | "reset") {
  const [row] = await db.select().from(authTokens).where(and(eq(authTokens.tokenHash, sha256(token)), eq(authTokens.purpose, purpose), gt(authTokens.expiresAt, new Date())));
  return row?.userId ?? null;
}
/** Single use: the row is deleted as it is read. */
export async function consumeToken(token: string, purpose: "verify" | "reset") {
  const [row] = await db.delete(authTokens).where(and(eq(authTokens.tokenHash, sha256(token)), eq(authTokens.purpose, purpose))).returning();
  return row && row.expiresAt > new Date() ? row.userId : null;
}
import "server-only";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db, schema as s } from "@/db";

const OPEN = ["active", "completed"];

/** Every portal query is keyed by the signed-in user's id; ids from the URL only narrow it further. */
export const myEnrollments = (userId: string) =>
  db.select({ e: s.enrollments, c: s.courses, cohort: s.cohorts, b: s.bookings }).from(s.enrollments)
    .innerJoin(s.courses, eq(s.courses.id, s.enrollments.courseId)).innerJoin(s.bookings, eq(s.bookings.id, s.enrollments.bookingId)).leftJoin(s.cohorts, eq(s.cohorts.id, s.enrollments.cohortId))
    .where(eq(s.enrollments.userId, userId)).orderBy(desc(s.enrollments.createdAt));

export const myEnrollment = async (userId: string, enrollmentId: string) =>
  /^[0-9a-f-]{36}$/.test(enrollmentId) ? (await myEnrollments(userId)).find((x) => x.e.id === enrollmentId) ?? null : null;
export const hasAccess = (status: string) => OPEN.includes(status);

export const myCertificates = (userId: string) =>
  db.select({ c: s.certificates }).from(s.certificates).innerJoin(s.enrollments, eq(s.enrollments.id, s.certificates.enrollmentId)).where(eq(s.enrollments.userId, userId)).orderBy(desc(s.certificates.issuedAt));
export const myRequests = (userId: string) =>
  db.select({ b: s.bookings }).from(s.bookings).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).where(eq(s.customers.userId, userId)).orderBy(desc(s.bookings.createdAt));
export const sessionsFor = (cohortIds: string[]) =>
  cohortIds.length ? db.select().from(s.classSessions).where(and(inArray(s.classSessions.cohortId, cohortIds), eq(s.classSessions.status, "published"))).orderBy(asc(s.classSessions.startsAt)) : Promise.resolve([]);

/** A private file opens only for a student whose active enrolment covers the material it belongs to. */
export async function studentCanOpen(userId: string, mediaId: string) {
  const [hit] = await db.select({ id: s.materials.id }).from(s.materials)
    .innerJoin(s.enrollments, and(eq(s.enrollments.courseId, s.materials.courseId), or(isNull(s.materials.cohortId), eq(s.materials.cohortId, s.enrollments.cohortId))))
    .where(and(eq(s.materials.mediaId, mediaId), eq(s.materials.status, "published"), eq(s.enrollments.userId, userId), inArray(s.enrollments.status, OPEN))).limit(1);
  return Boolean(hit);
}

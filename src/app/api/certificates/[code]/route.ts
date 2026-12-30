import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { certificatePdf } from "@/lib/certificates";

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const [c] = await db.select({ revoked: s.certificates.revokedAt }).from(s.certificates).where(eq(s.certificates.code, code));
  if (!c || c.revoked) return new Response("Not found", { status: 404 });
  const pdf = await certificatePdf(code);
  return new Response(Buffer.from(pdf!), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${code}.pdf"`, "Cache-Control": "private, no-store" } });
}

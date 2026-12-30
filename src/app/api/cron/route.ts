import { runMaintenance } from "@/lib/booking";

export const maxDuration = 60;

/** Daily: expires stale requests, sends reminders, clears expired sessions and tokens. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runMaintenance());
}

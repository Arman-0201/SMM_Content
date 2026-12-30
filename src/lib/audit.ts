import "server-only";
import { db, schema, type Tx } from "@/db";
export const audit = (userId: string | null, action: string, entity: string, entityId?: string | null, detail?: string, tx: Tx | typeof db = db) =>
  tx.insert(schema.auditLogs).values({ userId, action, entity, entityId: entityId ?? null, detail: detail?.slice(0, 500) });
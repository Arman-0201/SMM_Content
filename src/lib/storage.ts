import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { integrations } from "./env";
import { checkFile } from "./file-types";

const root = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOADS_DIR ?? ".data/uploads");
const local = (key: string) => {
  const p = path.resolve(/*turbopackIgnore: true*/ root, key);
  if (!p.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return p;
};

/** Blobs live in a private store: every read goes through /media/[id], which checks access. */
export async function store(file: File, limitMb = 50) {
  const buf = Buffer.from(await file.arrayBuffer());
  const type = checkFile(file.name, file.type, buf.subarray(0, 4096), file.size, limitMb);
  const key = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${type.ext}`;
  if (integrations().storage === "blob") {
    await put(key, buf, { access: "private", contentType: type.mime });
    return { storageKey: key, driver: "blob", mime: type.mime, size: buf.length };
  }
  if (process.env.VERCEL) throw new Error("BLOB_READ_WRITE_TOKEN is not configured");
  await mkdir(path.dirname(local(key)), { recursive: true });
  await writeFile(local(key), buf);
  return { storageKey: key, driver: "local", mime: type.mime, size: buf.length };
}

export async function removeStored(m: { storageKey: string; driver: string }) {
  if (m.driver === "blob") await del(m.storageKey);
  else await rm(local(m.storageKey), { force: true });
}

/** First bytes of an object uploaded straight from the browser, for signature checks. */
export async function readHead(key: string) {
  const r = await get(key, { access: "private", headers: { Range: "bytes=0-4095" } });
  if (!r || r.statusCode !== 200) return null;
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}
export const readLocal = (key: string) => readFile(/*turbopackIgnore: true*/ local(key));

/** Streams with Range support, which Safari requires for video. */
export async function serve(m: { storageKey: string; driver: string; mime: string }, range: string | null, headers: Record<string, string>) {
  const base = { ...headers, "Content-Type": m.mime, "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" };
  if (m.driver === "blob") {
    const r = await get(m.storageKey, { access: "private", headers: range ? { Range: range } : undefined });
    if (!r || r.statusCode !== 200) return null;
    const cr = r.headers.get("content-range"), len = r.headers.get("content-length");
    return new Response(r.stream, { status: cr ? 206 : 200, headers: { ...base, ...(cr ? { "Content-Range": cr } : {}), ...(len ? { "Content-Length": len } : {}) } });
  }
  const file = local(m.storageKey);
  const size = (await stat(/*turbopackIgnore: true*/ file).catch(() => null))?.size;
  if (size === undefined) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  let start = 0, end = size - 1, status = 200;
  if (match && (match[1] || match[2])) {
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    status = 206;
  }
  const body = Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ file, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(body, { status, headers: { ...base, "Content-Length": String(end - start + 1), ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}) } });
}
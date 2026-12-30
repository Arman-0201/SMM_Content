"use client";
import { upload } from "@vercel/blob/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteMediaAction, registerBlobAction, replaceMediaAction, updateMediaAction, uploadMediaAction } from "@/app/admin/actions";
import { LOCALES } from "@/lib/types";
import { useAdmin, useRun } from "./ui";

export type MediaItem = { id: string; filename: string; mime: string; size?: number; alt?: Record<string, string>; folderId?: string | null; visibility?: string };
const ACCEPT = { image: ".jpg,.jpeg,.png,.webp,.avif,.gif", video: ".mp4,.mov,.webm", any: ".jpg,.jpeg,.png,.webp,.avif,.gif,.mp4,.mov,.webm,.pdf,.docx,.pptx,.xlsx" };
const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", pdf: "application/pdf" };

export function Thumb({ m }: { m: Pick<MediaItem, "id" | "mime" | "filename"> }) {
  // eslint-disable-next-line @next/next/no-img-element -- private files need the admin's cookies, which the optimizer does not send
  return <div className="thumb">{m.mime.startsWith("image/") ? <img src={`/media/${m.id}`} alt="" loading="lazy" /> : m.mime.startsWith("video/") ? <video src={`/media/${m.id}#t=0.1`} preload="metadata" muted /> : m.filename.split(".").pop()}</div>;
}

export function useUpload() {
  const { blob } = useAdmin();
  const { run, busy } = useRun();
  const send = useCallback(async (files: File[], o: { folderId?: string; isPrivate?: boolean } = {}) => {
    const out: MediaItem[] = [];
    for (const f of files) {
      const ext = (f.name.split(".").pop() ?? "").toLowerCase().replace("jpeg", "jpg");
      const r = await run(async () => {
        if (blob) {
          const res = await upload(`uploads/${crypto.randomUUID()}.${ext}`, f, { access: "private", handleUploadUrl: "/api/blob", contentType: MIME[ext] ?? f.type, multipart: f.size > 20 * 1024 * 1024 });
          const reg = await registerBlobAction({ pathname: res.pathname, filename: f.name, ...o });
          return reg.ok ? { ok: true as const, data: [reg.data!] } : reg;
        }
        const fd = new FormData();
        fd.append("file", f);
        if (o.folderId) fd.set("folderId", o.folderId);
        if (o.isPrivate) fd.set("private", "1");
        return uploadMediaAction(fd);
      });
      if (r?.data) out.push(...r.data);
    }
    return out;
  }, [blob, run]);
  return { send, busy };
}

export function MediaPicker({ value, onChange, accept = "image", multiple, known }: { value: string[]; onChange: (ids: string[]) => void; accept?: "image" | "video" | "any"; multiple?: boolean; known: MediaItem[] }) {
  const { a } = useAdmin();
  const { send, busy } = useUpload();
  const dlg = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<MediaItem[]>(known);
  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    fetch(`/api/admin/media?accept=${accept}&q=${encodeURIComponent(q)}`, { signal: ac.signal }).then((r) => r.json()).then((x: MediaItem[]) => setItems((old) => [...x, ...old.filter((o) => value.includes(o.id) && !x.some((y) => y.id === o.id))])).catch(() => undefined);
    return () => ac.abort();
  }, [open, q, accept, value]);
  const pick = (id: string) => { onChange(multiple ? (value.includes(id) ? value.filter((v) => v !== id) : [...value, id]) : [id]); if (!multiple) dlg.current?.close(); };
  const find = (id: string) => items.find((i) => i.id === id) ?? known.find((i) => i.id === id);
  return (
    <div className="stack">
      {value.length > 0 && <div className="picked">{value.map((id, i) => { const m = find(id); return <div key={id} className="tile">{m && <Thumb m={m} />}<p>{m?.filename ?? id}</p><div className="row">{multiple && i > 0 && <button type="button" className="btn quiet sm" aria-label={a("Move up")} onClick={() => { const v = [...value]; [v[i - 1], v[i]] = [v[i], v[i - 1]]; onChange(v); }}>←</button>}<button type="button" className="btn quiet sm" onClick={() => onChange(value.filter((v) => v !== id))}>{a("Remove")}</button></div></div>; })}</div>}
      <div><button type="button" className="btn sm" onClick={() => { setOpen(true); dlg.current?.showModal(); }}>{a("Choose a file")}</button></div>
      <dialog ref={dlg} onClose={() => setOpen(false)}>
        <div className="stack">
          <div className="top"><h2>{a("Media library")}</h2><button type="button" className="btn sm" onClick={() => dlg.current?.close()}>{a("Close")}</button></div>
          <div className="row"><input className="in" style={{ maxWidth: "18rem" }} type="search" placeholder={a("Search")} aria-label={a("Search")} value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="btn">{a(busy ? "Uploading…" : "Upload")}<input type="file" className="vh" multiple={multiple} disabled={busy} accept={ACCEPT[accept]} onChange={async (e) => { const input = e.target; const up = await send([...(input.files ?? [])]); input.value = ""; if (up.length) { setItems((o) => [...up, ...o]); onChange(multiple ? [...value, ...up.map((u) => u.id)] : [up[0].id]); if (!multiple) dlg.current?.close(); } }} /></label></div>
          {items.length ? <div className="media">{items.map((m) => <button type="button" className="tile" key={m.id} aria-pressed={value.includes(m.id)} onClick={() => pick(m.id)}><Thumb m={m} /><p>{m.filename}</p></button>)}</div> : <p className="mute">{a("Nothing here yet")}</p>}
        </div>
      </dialog>
    </div>
  );
}

export function MediaLibrary({ items, folders, canWrite }: { items: MediaItem[]; folders: { id: string; name: string }[]; canWrite: boolean }) {
  const { a, ask } = useAdmin();
  const { send, busy: uploading } = useUpload();
  const { run, busy } = useRun();
  const [sel, setSel] = useState<MediaItem | null>(null);
  const [usage, setUsage] = useState<string[] | null>(null);
  const [priv, setPriv] = useState(false);
  const [folder, setFolder] = useState("");
  const dlg = useRef<HTMLDialogElement>(null);
  const openItem = (m: MediaItem) => { setSel(m); setUsage(null); dlg.current?.showModal(); fetch(`/api/admin/media?usage=${m.id}`).then((r) => r.json()).then(setUsage).catch(() => undefined); };
  return (
    <div className="stack">
      {canWrite && <div className="row">
        <label className="btn solid">{a(uploading ? "Uploading…" : "Upload")}<input type="file" className="vh" multiple disabled={uploading} accept={ACCEPT.any} onChange={async (e) => { const input = e.target; await send([...(input.files ?? [])], { folderId: folder || undefined, isPrivate: priv }); input.value = ""; }} /></label>
        <select className="in" style={{ width: "auto" }} aria-label={a("Folder")} value={folder} onChange={(e) => setFolder(e.target.value)}><option value="">{a("No folder")}</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
        <label className="check"><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} />{a("Upload as private")}</label>
      </div>}
      {items.length ? <div className="media">{items.map((m) => <button type="button" className="tile" key={m.id} onClick={() => openItem(m)}><Thumb m={m} /><p>{m.visibility === "private" && `(${a("private")}) `}{m.filename}</p></button>)}</div> : <div className="empty"><p>{a("Nothing here yet")}</p></div>}
      <dialog ref={dlg} onClose={() => setSel(null)}>
        {sel && <form className="cols" onSubmit={async (e) => { e.preventDefault(); if (await run(() => updateMediaAction(sel.id, { alt: sel.alt ?? {}, folderId: sel.folderId ?? null, visibility: sel.visibility ?? "public", filename: sel.filename }))) dlg.current?.close(); }}>
          <div className="stack">
            <h2>{sel.filename}</h2>
            <p className="hint">{a("Describe the picture for people who cannot see it")}</p>
            {LOCALES.map((l) => <div className="f" key={l}><label htmlFor={`alt-${l}`}>{a("Alternative text")} ({l.toUpperCase()})</label><input id={`alt-${l}`} value={sel.alt?.[l] ?? ""} onChange={(e) => setSel({ ...sel, alt: { ...sel.alt, [l]: e.target.value } })} /></div>)}
            <div className="two"><div className="f"><label htmlFor="m-name">{a("File name")}</label><input id="m-name" value={sel.filename} onChange={(e) => setSel({ ...sel, filename: e.target.value })} /></div>
              <div className="f"><label htmlFor="m-folder">{a("Folder")}</label><select id="m-folder" value={sel.folderId ?? ""} onChange={(e) => setSel({ ...sel, folderId: e.target.value || null })}><option value="">{a("No folder")}</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
              <div className="f"><label htmlFor="m-vis">{a("Visibility")}</label><select id="m-vis" value={sel.visibility} onChange={(e) => setSel({ ...sel, visibility: e.target.value })}><option value="public">{a("public")}</option><option value="private">{a("private")}</option></select></div></div>
            <div className="row">{canWrite && <><button className="btn solid" disabled={busy}>{a("Save")}</button>
              <label className="btn">{a("Replace file")}<input type="file" className="vh" accept={ACCEPT.any} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const fd = new FormData(); fd.set("file", f); if (await run(() => replaceMediaAction(sel.id, fd))) dlg.current?.close(); }} /></label>
              <button type="button" className="btn danger" disabled={busy || !!usage?.length} onClick={async () => { if (await ask("Delete permanently?", "This cannot be undone.") && await run(() => deleteMediaAction(sel.id))) dlg.current?.close(); }}>{a("Delete")}</button></>}
              <button type="button" className="btn" onClick={() => dlg.current?.close()}>{a("Close")}</button></div>
          </div>
          <div className="stack"><div className="tile"><Thumb m={sel} /></div><p className="mute small">{sel.mime} · {((sel.size ?? 0) / 1024 / 1024).toFixed(2)} MB</p><p className="small">{usage === null ? "…" : usage.length ? `${a("Used in")}: ${usage.map(a).join(", ")}` : a("Not used anywhere")}</p><a href={`/media/${sel.id}`} target="_blank">{a("Open")}</a></div>
        </form>}
      </dialog>
    </div>
  );
}

import { and, count, desc, eq, ilike, notLike } from "drizzle-orm";
import { Filters, Pager, Top } from "@/components/admin/bits";
import { MediaLibrary } from "@/components/admin/media";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";
import { isUuid } from "@/lib/docs";

const SIZE = 60;
export default async function Media({ searchParams }: Search) {
  const { a, lang, can } = await adminPage("media.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), type = one("type"), folder = one("folder"), vis = one("visibility"), m = s.media;
  const where = and(q ? ilike(m.filename, like(q)) : undefined, type === "image" ? ilike(m.mime, "image/%") : type === "video" ? ilike(m.mime, "video/%") : type === "doc" ? and(notLike(m.mime, "image/%"), notLike(m.mime, "video/%")) : undefined, isUuid(folder) ? eq(m.folderId, folder) : undefined, vis ? eq(m.visibility, vis) : undefined);
  const [[{ n }], items, folders] = await Promise.all([db.select({ n: count() }).from(m).where(where), db.select().from(m).where(where).orderBy(desc(m.createdAt)).limit(SIZE).offset((page - 1) * SIZE), db.select({ id: s.mediaFolders.id, name: s.mediaFolders.name }).from(s.mediaFolders)]);
  return (
    <>
      <Top title={a("Media library")} />
      <Filters lang={lang} q={q} selects={[{ name: "type", label: "Type", value: type, options: [["image", a("Images")], ["video", a("Videos")], ["doc", a("Documents")]] }, { name: "folder", label: "Folder", value: folder, options: folders.map((f) => [f.id, f.name]) }, { name: "visibility", label: "Visibility", value: vis, options: [["public", a("public")], ["private", a("private")]] }]} />
      <MediaLibrary canWrite={can("media.write")} folders={folders} items={items.map((i) => ({ id: i.id, filename: i.filename, mime: i.mime, size: i.size, alt: i.alt, folderId: i.folderId, visibility: i.visibility }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q, type, folder, visibility: vis }} path="/admin/media" />
    </>
  );
}

"use client";
import { mergeAttributes, Node } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useId } from "react";
import { useUpload } from "./media";
import { useAdmin } from "./ui";

/** Page link → embed address, for the hosts the sanitizer also allows. */
export function embedUrl(u: string): string | null {
  const yt = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/.exec(u);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = /vimeo\.com\/(\d+)/.exec(u);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  const ig = /instagram\.com\/(?:[\w.]+\/)?(reel|p)\/([\w-]+)/.exec(u);
  return ig ? `https://www.instagram.com/${ig[1]}/${ig[2]}/embed` : null;
}
const Embed = Node.create({
  name: "embed", group: "block", atom: true,
  addAttributes: () => ({ src: { default: null } }),
  parseHTML: () => [{ tag: "iframe[src]" }],
  renderHTML: ({ HTMLAttributes }) => ["iframe", mergeAttributes(HTMLAttributes, { allowfullscreen: "true", loading: "lazy" })],
});

export function RichEditor({ value, onChange, label }: { value: string; onChange: (html: string) => void; label: string }) {
  const { a } = useAdmin();
  const { send } = useUpload();
  const uid = useId();
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }), Image, Embed],
    content: value, immediatelyRender: false, editorProps: { attributes: { "aria-label": label, role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : e.getHTML()),
  });
  const on = useEditorState({ editor, selector: ({ editor: e }) => ({ bold: e?.isActive("bold"), italic: e?.isActive("italic"), h2: e?.isActive("heading", { level: 2 }), h3: e?.isActive("heading", { level: 3 }), ul: e?.isActive("bulletList"), ol: e?.isActive("orderedList"), quote: e?.isActive("blockquote"), link: e?.isActive("link") }) });
  if (!editor) return <div className="editor" />;
  const c = () => editor.chain().focus();
  const btn = (text: string, active: boolean | undefined, fn: () => void, title?: string) => <button type="button" title={title} aria-label={title} aria-pressed={!!active} onClick={fn}>{text}</button>;
  return (
    <div className="editor">
      <div className="tools" role="toolbar">
        {btn("B", on?.bold, () => c().toggleBold().run(), "Bold")}{btn("I", on?.italic, () => c().toggleItalic().run(), "Italic")}{btn("H2", on?.h2, () => c().toggleHeading({ level: 2 }).run())}{btn("H3", on?.h3, () => c().toggleHeading({ level: 3 }).run())}
        {btn("•", on?.ul, () => c().toggleBulletList().run(), "List")}{btn("1.", on?.ol, () => c().toggleOrderedList().run(), "Numbered list")}{btn("❝", on?.quote, () => c().toggleBlockquote().run(), "Quote")}
        {btn(a("Link"), on?.link, () => { if (on?.link) { c().unsetLink().run(); return; } const u = prompt("https://"); if (u && /^(https?:\/\/|\/|mailto:)/.test(u)) c().setLink({ href: u }).run(); })}
        {btn(a("Image"), false, () => document.getElementById(uid)?.click())}
        {btn(a("Video"), false, () => { const e = embedUrl(prompt("YouTube / Vimeo / Instagram") ?? ""); if (e) c().insertContent({ type: "embed", attrs: { src: e } }).run(); })}
        {btn("↶", false, () => c().undo().run(), "Undo")}{btn("↷", false, () => c().redo().run(), "Redo")}
        <input id={uid} aria-label={a("Image")} type="file" hidden accept=".jpg,.jpeg,.png,.webp,.avif,.gif" onChange={async (e) => { const input = e.target; const [m] = await send([...(input.files ?? [])]); input.value = ""; if (m) c().setImage({ src: `/media/${m.id}`, alt: "" }).run(); }} />
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}

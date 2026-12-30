import sanitize from "sanitize-html";

/** The only path by which CMS rich text reaches the page. Runs on save and again on render. */
export const cleanHtml = (html: string) =>
  sanitize(html, {
    allowedTags: ["p", "br", "h2", "h3", "h4", "strong", "em", "u", "s", "a", "ul", "ol", "li", "blockquote", "code", "pre", "hr", "img", "iframe", "figure", "figcaption"],
    allowedAttributes: { a: ["href", "target", "rel"], img: ["src", "alt", "width", "height", "loading"], iframe: ["src", "allowfullscreen", "loading", "title"] },
    allowedSchemes: ["https", "http", "mailto", "tel"],
    allowedIframeHostnames: ["www.youtube-nocookie.com", "player.vimeo.com", "www.instagram.com"],
    transformTags: {
      a: (tagName, a) => ({ tagName, attribs: /^https?:/.test(a.href ?? "") ? { ...a, target: "_blank", rel: "noopener noreferrer" } : a }),
      img: (tagName, a) => ({ tagName, attribs: { ...a, loading: "lazy" } }),
    },
    exclusiveFilter: (f) => (f.tag === "iframe" && !f.attribs.src) || (f.tag === "img" && !/^(\/media\/|https:)/.test(f.attribs.src ?? "")),
  });
export const plainText = (html: string) => sanitize(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
export const readingMinutes = (html: string) => Math.max(1, Math.round(plainText(html).split(" ").length / 200));
export const safeUrl = (u: string | null | undefined) => (u && /^(https?:\/\/|\/(?!\/)|mailto:|tel:|#)/i.test(u) ? u : undefined);
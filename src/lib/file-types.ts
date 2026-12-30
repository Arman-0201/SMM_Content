type Kind = { mime: string; ext: string; test: (b: Buffer) => boolean };
const ascii = (b: Buffer, at: number, s: string) => b.subarray(at, at + s.length).toString("latin1") === s;
const zip = (b: Buffer) => ascii(b, 0, "PK\u0003\u0004");
const office = "application/vnd.openxmlformats-officedocument.";

/** Allow-list keyed by extension, each verified by file signature. SVG and HTML are excluded: they can carry scripts. */
export const FILE_TYPES: Record<string, Kind> = {
  jpg: { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 },
  png: { mime: "image/png", ext: "png", test: (b) => ascii(b, 1, "PNG") },
  webp: { mime: "image/webp", ext: "webp", test: (b) => ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP") },
  avif: { mime: "image/avif", ext: "avif", test: (b) => ascii(b, 4, "ftypavif") || ascii(b, 4, "ftypmif1") },
  gif: { mime: "image/gif", ext: "gif", test: (b) => ascii(b, 0, "GIF8") },
  mp4: { mime: "video/mp4", ext: "mp4", test: (b) => ascii(b, 4, "ftyp") },
  mov: { mime: "video/quicktime", ext: "mov", test: (b) => ascii(b, 4, "ftypqt") },
  webm: { mime: "video/webm", ext: "webm", test: (b) => b.readUInt32BE(0) === 0x1a45dfa3 },
  pdf: { mime: "application/pdf", ext: "pdf", test: (b) => ascii(b, 0, "%PDF-") },
  docx: { mime: `${office}wordprocessingml.document`, ext: "docx", test: zip },
  pptx: { mime: `${office}presentationml.presentation`, ext: "pptx", test: zip },
  xlsx: { mime: `${office}spreadsheetml.sheet`, ext: "xlsx", test: zip },
};
export const ACCEPT = [".jpg", ".jpeg", ...Object.keys(FILE_TYPES).filter((k) => k !== "jpg").map((k) => `.${k}`)].join(",");
export class FileRejected extends Error {}

export function checkFile(name: string, _claimed: string, head: Buffer, size: number, limitMb: number): Kind {
  const ext = name.split(".").pop()?.toLowerCase().replace("jpeg", "jpg") ?? "";
  const kind = Object.hasOwn(FILE_TYPES, ext) ? FILE_TYPES[ext] : undefined;
  if (!kind) throw new FileRejected("File type is not allowed");
  if (size > limitMb * 1024 * 1024) throw new FileRejected(`File is larger than ${limitMb} MB`);
  if (head.length < 12 || !kind.test(head)) throw new FileRejected("File content does not match its type");
  return kind;
}
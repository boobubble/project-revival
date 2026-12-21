// Physical V5 storage contract, not chat rate limits or administrator settings.
export const ATTACHMENT_BUCKET = "chat-attachments";
export const ATTACHMENT_MAX_BYTES = 52_428_800;
export const ATTACHMENT_MAX_COUNT = 4;
export const ATTACHMENT_MIMES = [
  "image/png", "image/jpeg", "image/webp", "image/gif", "image/heic", "image/heif",
  "video/mp4", "video/webm", "video/quicktime", "video/x-matroska",
  "audio/mpeg", "audio/ogg", "audio/wav", "audio/mp4", "audio/aac",
  "application/pdf", "application/zip",
] as const;
export type AttachmentMime = (typeof ATTACHMENT_MIMES)[number];
export type ChatAttachment = {
  id: string;
  path: string;
  mime: string;
  size: number;
  /** Optional render kind; derives from MIME when absent. */
  kind?: "image" | "video" | "audio" | "file";
};
export type UploadedAttachment = { path: string; mime: AttachmentMime; size: number };

export function validateAttachment(type: string, size: number): string | null {
  if (!ATTACHMENT_MIMES.some((mime) => mime === type))
    return "Choose a supported image, video, audio or document file.";
  if (!Number.isInteger(size) || size < 1 || size > ATTACHMENT_MAX_BYTES)
    return "Files must be between 1 byte and 50 MB.";
  return null;
}

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "application/pdf": "pdf",
  "application/zip": "zip",
};

export function attachmentPath(userId: string, id: string, mime: string): string {
  const ext = EXTENSIONS[mime];
  if (!ext) throw new Error("Invalid attachment type");
  return `u/${userId}/${id}.${ext}`;
}

export function ownsAttachmentPath(path: string, userId: string): boolean {
  const parts = path.split("/");
  if (parts.length !== 3 || parts[0] !== "u" || parts[1] !== userId) return false;
  const name = parts[2] ?? "";
  const match =
    /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([^.]+)$/i.exec(name);
  const ext = match?.[2]?.toLowerCase();
  if (!match || !ext) return false;
  return (Object.values(EXTENSIONS) as string[]).includes(ext);
}

// Magic-byte signatures for the file types we accept.
export function signatureMatches(bytes: Uint8Array, mime: string): boolean {
  const starts = (signature: number[], offset = 0) =>
    signature.every((value, index) => bytes[offset + index] === value);
  const isoBmff = () => starts([102, 116, 121, 112], 4); // "ftyp" at offset 4
  switch (mime) {
    case "image/png":
      return starts([137, 80, 78, 71, 13, 10, 26, 10]);
    case "image/jpeg":
      return starts([255, 216, 255]);
    case "image/webp":
      return starts([82, 73, 70, 70]) && starts([87, 69, 66, 80], 8);
    case "image/gif":
      return starts([71, 73, 70, 56, 55, 97]) || starts([71, 73, 70, 56, 57, 97]);
    case "image/heic":
    case "image/heif":
      // ISO BMFF container; HEIC/HEIF brand at offset 8.
      return isoBmff() && (starts([104, 101, 105, 99], 8) || starts([104, 101, 105, 102], 8));
    case "video/mp4":
    case "audio/mp4":
      // ISO BMFF container shared by MP4 and M4A.
      return isoBmff();
    case "video/quicktime":
      return starts([113, 116, 102, 111], 4) || isoBmff(); // "qtfo" or large MP4-style MOV
    case "video/webm":
    case "video/x-matroska":
      return starts([0x1a, 0x45, 0xdf, 0xa3]); // EBML
    case "audio/mpeg":
      // MP3 frame sync or ID3 tag.
      return (starts([0xff, 0xe0]) || starts([0xff, 0xe1]) || starts([0xff, 0xe2])) || starts([73, 68, 51]);
    case "audio/ogg":
      return starts([79, 71, 71, 83]); // "OggS"
    case "audio/wav":
      return starts([82, 73, 70, 70]) && starts([87, 65, 86, 69], 8);
    case "audio/aac":
      // ADTS sync word.
      return starts([0xff, 0xf1]) || starts([0xff, 0xf9]);
    case "application/pdf":
      return starts([37, 80, 68, 70]); // "%PDF"
    case "application/zip":
      return starts([80, 75, 3, 4]); // "PK.."
    default:
      return false;
  }
}

// Rendering derives kind from persisted MIME, not a new database column.
export function attachmentKind(mime: string): "image" | "video" | "audio" | "file" {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "file";
}
export function attachmentLabel(mime: string): string {
  const labels: Record<string, string> = {
    "image/png": "PNG image",
    "image/jpeg": "JPEG image",
    "image/webp": "WebP image",
    "image/gif": "GIF image",
    "image/heic": "HEIC image",
    "image/heif": "HEIF image",
    "video/mp4": "MP4 video",
    "video/webm": "WebM video",
    "video/quicktime": "MOV video",
    "video/x-matroska": "MKV video",
    "audio/mpeg": "MP3 audio",
    "audio/ogg": "OGG audio",
    "audio/webm": "WebM audio",
    "audio/wav": "WAV audio",
    "audio/mp4": "M4A audio",
    "audio/aac": "AAC audio",
    "application/pdf": "PDF document",
    "application/zip": "ZIP archive",
  };
  return labels[mime] ?? "File attachment";
}

import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_MAX_COUNT,
  ATTACHMENT_MIMES,
  attachmentPath,
  attachmentKind,
  ownsAttachmentPath,
  signatureMatches,
  validateAttachment,
} from "@/lib/chat/attachments";

describe("V5 attachment contract", () => {
  it("limits each file to 1 through 52428800 bytes", () => {
    expect(validateAttachment("image/png", 1)).toBeNull();
    expect(validateAttachment("application/pdf", 52_428_800)).toBeNull();
    expect(validateAttachment("image/png", 0)).not.toBeNull();
    expect(validateAttachment("image/png", 52_428_801)).not.toBeNull();
  });
  it("supports the 17 approved MIME types and rejects everything else", () => {
    expect(ATTACHMENT_MIMES).toHaveLength(17);
    for (const mime of ATTACHMENT_MIMES) expect(validateAttachment(mime, 100)).toBeNull();
    for (const mime of [
      "image/svg+xml",
      "text/html",
      "application/rtf",
      "application/vnd.ms-excel",
    ])
      expect(validateAttachment(mime, 100)).not.toBeNull();
  });
  it("retains the four-attachment database contract", () => {
    expect(ATTACHMENT_MAX_COUNT).toBe(4);
  });
  it("derives the render kind from the persisted MIME", () => {
    expect(attachmentKind("image/png")).toBe("image");
    expect(attachmentKind("video/mp4")).toBe("video");
    expect(attachmentKind("audio/mpeg")).toBe("audio");
    expect(attachmentKind("application/pdf")).toBe("file");
    expect(attachmentKind("application/zip")).toBe("file");
  });
  it("validates signatures rather than trusting file labels", () => {
    expect(
      signatureMatches(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), "image/png"),
    ).toBe(true);
    expect(signatureMatches(new Uint8Array([255, 216, 255]), "image/jpeg")).toBe(true);
    expect(signatureMatches(new Uint8Array([71, 73, 70, 56, 57, 97]), "image/gif")).toBe(true);
    expect(
      signatureMatches(
        new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]),
        "image/webp",
      ),
    ).toBe(true);
    expect(signatureMatches(new Uint8Array([37, 80, 68, 70, 1, 4]), "application/pdf")).toBe(true);
    expect(signatureMatches(new Uint8Array([80, 75, 3, 4]), "application/zip")).toBe(true);
    expect(signatureMatches(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), "video/webm")).toBe(true);
    expect(signatureMatches(new Uint8Array([79, 71, 71, 83]), "audio/ogg")).toBe(true);
    expect(signatureMatches(new TextEncoder().encode("<script>alert(1)</script>"), "image/png")).toBe(
      false,
    );
    expect(signatureMatches(new TextEncoder().encode("<script>alert(1)</script>"), "application/pdf")).toBe(
      false,
    );
  });
  it("prevents other owners and path traversal from being attached or deleted", () => {
    const owner = "11111111-1111-4111-8111-111111111111";
    const id = "22222222-2222-4222-8222-222222222222";
    const path = attachmentPath(owner, id, "application/pdf");
    expect(path).toBe(`u/${owner}/${id}.pdf`);
    expect(ownsAttachmentPath(path, owner)).toBe(true);
    expect(ownsAttachmentPath(path, id)).toBe(false);
    expect(ownsAttachmentPath(`u/${owner}/../${id}.pdf`, owner)).toBe(false);
    expect(ownsAttachmentPath(`u/${owner}/${id}.svg`, owner)).toBe(false);
  });
});

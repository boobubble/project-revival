import { describe, expect, it } from "vitest";
import { attachmentBrowserUrl } from "@/lib/chat/attachment-url";

describe("browser-accessible attachment URLs", () => {
  it("keeps the signed path and query but never returns the private server origin", () => {
    expect(
      attachmentBrowserUrl(
        "http://backend-internal:54321/storage/v1/object/sign/chat-attachments/u/image.png?token=test-signature",
        "https://preview-storage.example.test",
      ),
    ).toBe(
      "https://preview-storage.example.test/storage/v1/object/sign/chat-attachments/u/image.png?token=test-signature",
    );
  });
});

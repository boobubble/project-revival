import { describe, expect, it } from "vitest";
import { checkMedia, postBody } from "@/components/social/feed-composer";

describe("feed composer rules", () => {
  it("appends the chosen feeling to the post text", () => {
    expect(postBody("Great day ", "😊 happy")).toBe("Great day\n\n— feeling 😊 happy");
  });
  it("keeps the text unchanged without a feeling", () => {
    expect(postBody("Hello", null)).toBe("Hello");
  });
  it("rejects unsupported media types and files over 10 MB", () => {
    expect(checkMedia({ type: "application/pdf", size: 10 })).not.toBeNull();
    expect(checkMedia({ type: "image/png", size: 11 * 1024 * 1024 })).not.toBeNull();
    expect(checkMedia({ type: "image/png", size: 1024 })).toBeNull();
  });
});

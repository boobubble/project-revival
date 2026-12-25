import { expect, it } from "vitest";
import { radioWriteSchema } from "@/lib/social/radio";
it("accepts direct HTTPS station addresses without inventing availability", () => {
  expect(
    radioWriteSchema.parse({
      name: "Provided station",
      streamUrl: "https://radio.example/audio.mp3",
      enabled: false,
      expectedVersion: 0,
    }).enabled,
  ).toBe(false);
});
it("rejects credential/query-token URLs and insecure streams", () => {
  for (const streamUrl of [
    "http://radio.example/audio.mp3",
    "https://user:password@radio.example/audio.mp3",
    "https://radio.example/audio?token=secret",
    "https://localhost/audio",
  ])
    expect(
      radioWriteSchema.safeParse({
        name: "Provided station",
        streamUrl,
        enabled: true,
        expectedVersion: 0,
      }).success,
    ).toBe(false);
});

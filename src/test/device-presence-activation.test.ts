import { describe, expect, it } from "vitest";
import {
  devicePresenceRequested,
  mergeDevicePresence,
  type PresenceRow,
} from "@/lib/chat/device-presence";
import { emptyRuntime, endpointSchema } from "@/lib/system/contracts";

const row = (key: string, guest = false): PresenceRow => ({
  presence_key: key,
  user_id: guest ? null : key,
  display_name: key,
  avatar_url: null,
  gender: null,
  status: "away",
  is_guest: guest,
});

describe("device presence activation", () => {
  it("is off by default: no saved setting and no build flag", () => {
    expect(devicePresenceRequested(null, undefined)).toBe(false);
    expect(devicePresenceRequested(undefined, "false")).toBe(false);
    expect(devicePresenceRequested(undefined, "TRUE")).toBe(false);
  });

  it("stays off until gateway chat itself is explicitly activated", () => {
    expect(devicePresenceRequested({ enabled: true, chatEnabled: false }, "true")).toBe(false);
    expect(devicePresenceRequested({ enabled: true, chatEnabled: null }, "true")).toBe(false);
    expect(devicePresenceRequested({ enabled: true }, "true")).toBe(false);
    expect(devicePresenceRequested({ enabled: false, chatEnabled: true }, "true")).toBe(false);
  });

  it("turns on only through the explicit activation", () => {
    expect(devicePresenceRequested({ enabled: true, chatEnabled: true }, undefined)).toBe(true);
    expect(devicePresenceRequested(null, "true")).toBe(true);
  });

  it("an installation without saved gateway settings has no activation", () => {
    expect(emptyRuntime.websocket).toBeNull();
    expect(devicePresenceRequested(emptyRuntime.websocket, undefined)).toBe(false);
  });

  it("a saved gateway endpoint does not activate chat unless asked to", () => {
    const saved = endpointSchema.parse({
      identifier: "websocket",
      url: "wss://ws.example.com/chat",
      enabled: true,
    });
    expect(saved.chatEnabled).toBe(false);
  });

  it("keeps the original member list unchanged when device presence is unavailable", () => {
    const original = [row("u1"), row("g1", true), row("u2")];
    expect(mergeDevicePresence(original, null)).toBe(original);
  });

  it("when active, replaces signed-in members with leased devices and keeps guests", () => {
    const merged = mergeDevicePresence([row("u1"), row("g1", true)], [row("u2")]);
    expect(merged.map((p) => p.presence_key)).toEqual(["g1", "u2"]);
    expect(mergeDevicePresence([row("u1")], [])).toEqual([]);
  });
});

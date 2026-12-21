import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  DIAGNOSTIC_MARKER,
  DIAGNOSTIC_PATH,
  DIAGNOSTIC_WATCHDOG_SCRIPT,
} from "@/lib/dev/diagnostic-watchdog";

const fallback = () => document.querySelector("[data-secure-auth-fallback]");
const size = (width: number, height: number) =>
  vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockReturnValue({ width, height, left: 0, top: 0 } as DOMRect);
function page(style = "") {
  const main = document.createElement("main");
  main.setAttribute(DIAGNOSTIC_MARKER, "page");
  main.setAttribute("style", style);
  main.innerHTML = "<h1>Secure WebSocket authentication test</h1>";
  document.body.appendChild(main);
  return main;
}
const start = () => new Function(DIAGNOSTIC_WATCHDOG_SCRIPT)();

beforeEach(() => {
  vi.useFakeTimers();
  window.history.pushState({}, "", DIAGNOSTIC_PATH);
});
afterEach(() => {
  // Leaving the page makes the script remove its panel and listeners.
  window.history.pushState({}, "", "/");
  vi.advanceTimersByTime(1500);
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("stays silent while the diagnostic page is painted", () => {
  size(600, 400);
  page();
  start();
  vi.advanceTimersByTime(6000);
  expect(fallback()).toBeNull();
});

it("shows a standalone heading, session status and reason when the page never appears", () => {
  start();
  vi.advanceTimersByTime(1500);
  expect(fallback()).toBeNull();
  vi.advanceTimersByTime(1500);
  const text = fallback()?.textContent ?? "";
  expect(text).toContain("Secure WebSocket authentication test");
  expect(text).toContain("Session: not checked");
  expect(text).toContain("never drawn");
  expect(fallback()?.parentElement).toBe(document.documentElement);
});

it("reports a page that exists but is hidden, then steps aside once it shows", () => {
  size(600, 400);
  const main = page("display:none");
  start();
  vi.advanceTimersByTime(3000);
  expect(fallback()?.textContent).toContain("is not displayed");
  main.setAttribute("style", "");
  vi.advanceTimersByTime(1500);
  expect(fallback()).toBeNull();
});

it("shows a page error without any token-like text", () => {
  start();
  const token = `eyJ${"a".repeat(20)}.${"b".repeat(20)}.${"c".repeat(20)}`;
  window.dispatchEvent(new ErrorEvent("error", { message: `Init failed for ${token}` }));
  vi.advanceTimersByTime(3000);
  const text = fallback()?.textContent ?? "";
  expect(text).toContain("Page error: Init failed for [redacted]");
  expect(text).not.toContain("eyJ");
});

it("does nothing on any other page", () => {
  window.history.pushState({}, "", "/chatroom");
  start();
  vi.advanceTimersByTime(6000);
  expect(fallback()).toBeNull();
});

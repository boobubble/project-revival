import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SeoResult } from "@/lib/seo/seo.types";

export type SeoMessage = { tone: "error" | "success"; text: string };
export type SeoScope = readonly ["seo", string, number];

/** Runs one admin action, shows its outcome and refreshes every SEO list afterwards. */
export function useSeoAction() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<SeoMessage | null>(null);
  const run = useCallback(
    async <T>(work: () => Promise<SeoResult<T>>, success: string): Promise<SeoResult<T>> => {
      setBusy(true);
      setMessage(null);
      try {
        const result = await work();
        if (result.ok) {
          setMessage({ tone: "success", text: success });
          await client.invalidateQueries({ queryKey: ["seo"] });
        } else setMessage({ tone: "error", text: result.error });
        return result;
      } catch {
        const error = "The request could not be completed. Please try again.";
        setMessage({ tone: "error", text: error });
        return { ok: false, error };
      } finally {
        setBusy(false);
      }
    },
    [client],
  );
  return { busy, message, setMessage, run };
}

export function loadError(error: unknown): string {
  return error instanceof Error && error.message === "Administrator access is required."
    ? "Administrator access is required to manage SEO content."
    : "This could not be loaded. Check your connection and try again.";
}

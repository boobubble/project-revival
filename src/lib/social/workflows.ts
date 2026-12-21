import type { SocialEntry } from "./contracts";

export type EntrySort = "newest" | "oldest" | "activity";
export function sortEntries(entries: SocialEntry[], sort: EntrySort) {
  return [...entries].sort((a, b) => {
    const difference =
      sort === "activity"
        ? b.likes + b.comments + b.votes - (a.likes + a.comments + a.votes)
        : (Date.parse(b.createdAt) - Date.parse(a.createdAt)) * (sort === "oldest" ? -1 : 1);
    return difference || a.id.localeCompare(b.id);
  });
}

export function localDateTime(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function isoDateTime(value: string): string | null {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

type ShareServices = {
  share?: (value: { url: string; title: string }) => Promise<void>;
  copy?: (value: string) => Promise<void>;
};
export async function shareEntry(url: string, title: string, services: ShareServices) {
  try {
    if (services.share) {
      await services.share({ url, title });
      return { ok: true, message: "Shared." };
    }
    if (services.copy) {
      await services.copy(url);
      return { ok: true, message: "Link copied." };
    }
    return { ok: false, message: "Sharing is unavailable. Copy the link below." };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return null;
    return { ok: false, message: "The link could not be shared. Copy the link below." };
  }
}

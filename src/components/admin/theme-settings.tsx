import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useSocialIdentity } from "@/lib/social/identity";
import { getAdminThemeDefaults, saveAdminThemeDefaults } from "@/lib/themes.functions";
import { darkDefaults, type ThemeDefaults } from "@/lib/themes";
import { useTheme } from "@/components/theme/theme-provider";
export function ThemeSettings() {
  const identity = useSocialIdentity();
  const load = useServerFn(getAdminThemeDefaults);
  const save = useServerFn(saveAdminThemeDefaults);
  const { setDefaults } = useTheme();
  const current = useRef(identity);
  current.current = identity;
  const [draft, setDraft] = useState<ThemeDefaults>(darkDefaults);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["admin", "themes", identity.id, identity.revision],
    queryFn: () => load(),
    enabled: !!identity.id,
    retry: false,
  });
  useEffect(() => {
    if (query.data) setDraft(query.data.defaults);
    setNote(null);
  }, [query.data, identity.id, identity.revision]);
  async function submit() {
    const started = identity;
    setBusy(true);
    setNote(null);
    try {
      const result = await save({ data: draft });
      if (current.current.id !== started.id || current.current.revision !== started.revision)
        return;
      setDefaults(result.defaults);
      setNote("Default themes saved. Existing personal preferences are unchanged.");
      void query.refetch();
    } catch {
      if (current.current.id === started.id && current.current.revision === started.revision)
        setNote("Default themes could not be saved. Please retry.");
    } finally {
      if (current.current.id === started.id && current.current.revision === started.revision)
        setBusy(false);
    }
  }
  return (
    <section className="space-y-5">
      <header>
        <p className="text-xs uppercase text-muted-foreground">Settings → Appearance</p>
        <h1 className="mt-1 text-2xl font-extrabold">Theme Settings</h1>
      </header>
      {identity.id === undefined || (!!identity.id && query.isPending) ? (
        <p role="status">Checking administrator access…</p>
      ) : !identity.id ? (
        <div className="rounded-xl border p-6">
          <h2 className="font-bold">Administrator sign-in required</h2>
          <Button asChild className="mt-4">
            <Link to="/account" search={{ mode: "signin" }}>
              Open my account
            </Link>
          </Button>
        </div>
      ) : query.isError || !query.data ? (
        <p role="alert">
          Administrator access could not be verified. Theme controls are unavailable.
        </p>
      ) : (
        <div className="premium-panel max-w-2xl space-y-6 rounded-xl border bg-card p-6">
          <p className="text-sm text-muted-foreground">
            Defaults apply only when no personal preference exists. Public and application choices
            stay independent.
          </p>
          {(["public", "application"] as const).map((area) => (
            <fieldset key={area} disabled={busy || !query.data.available}>
              <legend className="mb-2 font-semibold">
                Default {area === "public" ? "Public" : "Application"} Theme
              </legend>
              <div className="flex gap-6">
                {(["light", "dark"] as const).map((theme) => (
                  <Label key={theme} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`${area}-theme`}
                      checked={draft[area] === theme}
                      onChange={() => setDraft((value) => ({ ...value, [area]: theme }))}
                    />
                    {theme === "light" ? "Light" : "Dark"}
                  </Label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Saved default: {query.data.defaults[area]}
              </p>
            </fieldset>
          ))}
          {!query.data.available && (
            <p role="alert">
              Settings storage is unavailable. Dark remains the fallback; no changes are saved.
            </p>
          )}
          <Button disabled={busy || !query.data.available} onClick={() => void submit()}>
            {busy ? "Saving…" : "Save default themes"}
          </Button>
          {note && (
            <p role="status" className="text-sm">
              {note}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

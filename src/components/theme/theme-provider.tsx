import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSocialIdentity } from "@/lib/social/identity";
import { getUserTheme, saveUserTheme } from "@/lib/themes.functions";
import {
  darkDefaults,
  resolveTheme,
  themeArea,
  validTheme,
  type Theme,
  type ThemeDefaults,
} from "@/lib/themes";
export type ThemeBootstrap = {
  defaults: ThemeDefaults;
  available: boolean;
  personal: { public: Theme | null; application: Theme | null };
};
const ThemeContext = createContext({
  theme: "dark" as Theme,
  toggle: () => {},
  setDefaults: (_value: ThemeDefaults) => {},
});
function cookieTheme(name: string) {
  return validTheme(
    document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${name}=`))
      ?.split("=")[1],
  );
}
function writeCookie(name: string, theme: Theme) {
  document.cookie = `${name}=${theme}; Path=/; Max-Age=31536000; ${location.protocol === "https:" ? "SameSite=None; Secure" : "SameSite=Lax"}`;
}
export function ThemeProvider({
  initial,
  children,
}: {
  initial: ThemeBootstrap;
  children: ReactNode;
}) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const area = themeArea(path);
  const identity = useSocialIdentity();
  const scope = `${identity.id ?? "guest"}:${identity.revision}`;
  const current = useRef(scope);
  current.current = scope;
  const read = useServerFn(getUserTheme);
  const save = useServerFn(saveUserTheme);
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const [defaults, setDefaults] = useState(initial.defaults ?? darkDefaults);
  const [personal, setPersonal] = useState(initial.personal);
  const [account, setAccount] = useState<{ scope: string; theme: Theme | null } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setNote(null);
    if (identity.id) {
      const local = cookieTheme(`yz_theme_user_${identity.id}`);
      void read()
        .then(({ theme }) => {
          if (alive) setAccount({ scope, theme: theme ?? local });
        })
        .catch(() => {
          if (alive) setAccount({ scope, theme: local });
        });
    }
    return () => {
      alive = false;
    };
  }, [identity.id, scope, read]);
  const pending =
    area === "application" &&
    (identity.id === undefined || (!!identity.id && account?.scope !== scope));
  const preferenceArea = area === "application" && !identity.id ? "public" : area;
  const explicit =
    area === "application" && identity.id
      ? account?.scope === scope
        ? account.theme
        : null
      : personal[preferenceArea];
  const theme = resolveTheme(explicit, defaults[area]);
  useLayoutEffect(() => {
    if (pending) return;
    const root = document.documentElement;
    root.classList.remove("dark", "light", "theme-glass", "theme-cyber", "theme-black");
    root.classList.add(theme, "theme-neon");
    root.dataset["yaarzoAppearance"] = theme;
    root.style.colorScheme = theme;
  }, [theme, pending, area]);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setNote(null);
    if (area === "application" && identity.id) {
      setAccount({ scope, theme: next });
      writeCookie(`yz_theme_user_${identity.id}`, next);
      const started = scope;
      saves.current = saves.current
        .catch(() => undefined)
        .then(async () => {
          if (current.current !== started) return;
          try {
            await save({ data: next });
          } catch {
            if (current.current === started)
              setNote("Theme changed on this browser. Account saving failed; try again.");
          }
        });
    } else {
      setPersonal((value) => ({ ...value, [preferenceArea]: next }));
      writeCookie(`yz_theme_${preferenceArea}`, next);
    }
  }
  return (
    <ThemeContext.Provider value={{ theme, toggle, setDefaults }}>
      <div style={pending ? { visibility: "hidden" } : undefined}>{children}</div>
      {note && (
        <p
          role="status"
          className="fixed bottom-4 left-4 z-50 max-w-sm rounded-lg border bg-card p-3 text-sm text-foreground"
        >
          {note}
        </p>
      )}
    </ThemeContext.Provider>
  );
}
export const useTheme = () => useContext(ThemeContext);
export function ThemeIcon() {
  const { theme, toggle } = useTheme();
  const label = theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode";
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={toggle}
      className="size-9 shrink-0 text-foreground"
    >
      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

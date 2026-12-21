import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useServerFn } from "@tanstack/react-start";
import { useSocialIdentity } from "@/lib/social/identity";
import { getUserChatTheme, saveUserChatTheme } from "@/lib/chat-theme.functions";
import {
  CHAT_THEME_KEYS,
  CHAT_THEMES,
  DEFAULT_CHAT_THEME,
  isChatThemeKey,
  type ChatThemeKey,
} from "@/lib/chat-themes";

const ChatThemeContext = createContext<{
  theme: ChatThemeKey;
  ready: boolean;
  setTheme: (theme: ChatThemeKey) => Promise<void>;
}>({ theme: DEFAULT_CHAT_THEME, ready: false, setTheme: async () => undefined });

const CACHE_PREFIX = "yaarzo:chatroom-theme:";
const cacheKey = (id: string | null) => `${CACHE_PREFIX}${id ?? "guest"}`;

function readCachedTheme(id: string | null) {
  try {
    const value = localStorage.getItem(cacheKey(id));
    return isChatThemeKey(value) ? value : null;
  } catch {
    return null;
  }
}

function cacheTheme(id: string | null, theme: ChatThemeKey) {
  try {
    localStorage.setItem(cacheKey(id), theme);
  } catch {
    // The in-memory choice still applies when browser storage is unavailable.
  }
}

const subscribeNothing = () => () => undefined;

export function ChatThemeProvider({ children }: { children: ReactNode }) {
  const identity = useSocialIdentity();
  const read = useServerFn(getUserChatTheme);
  const save = useServerFn(saveUserChatTheme);
  const scope = identity.id === undefined ? null : `${identity.id ?? "guest"}:${identity.revision}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const saves = useRef<Promise<unknown>>(Promise.resolve());
  const [selection, setSelection] = useState<{ scope: string; theme: ChatThemeKey } | null>(null);
  const [readyScope, setReadyScope] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const scopeKey = scope ?? "pending";
  // Browser storage is absent during server rendering, so hydration starts from the default.
  const cacheId = identity.id ?? null;
  const cachedTheme = useSyncExternalStore(
    subscribeNothing,
    () => readCachedTheme(cacheId),
    () => null,
  );
  const theme = selection?.scope === scopeKey ? selection.theme : cachedTheme ?? DEFAULT_CHAT_THEME;
  const ready = readyScope === scopeKey;

  useLayoutEffect(() => {
    const root = document.documentElement;
    const selected = CHAT_THEMES.find((item) => item.key === theme) ?? CHAT_THEMES[0]!;
    root.dataset["yaarzoTheme"] = selected.key;
    root.dataset["yaarzoThemeVariant"] = selected.variant;
    root.style.setProperty("--yaarzo-theme-accent", selected.accent);
    root.style.setProperty("--yaarzo-theme-gradient", selected.gradient);
    if (document.body) document.body.dataset["yaarzoTheme"] = selected.key;
  }, [theme]);

  useEffect(() => {
    if (identity.id === undefined) return;
    const id = identity.id;
    const requestScope = `${id ?? "guest"}:${identity.revision}`;
    let live = true;
    const cached = readCachedTheme(id);
    if (cached) setSelection({ scope: requestScope, theme: cached });
    if (!id) {
      setReadyScope(requestScope);
      return () => {
        live = false;
      };
    }
    void read()
      .then(({ theme: saved }) => {
        if (!live || currentScope.current !== requestScope) return;
        const next = saved ?? cached ?? DEFAULT_CHAT_THEME;
        setSelection({ scope: requestScope, theme: next });
        cacheTheme(id, next);
        setReadyScope(requestScope);
      })
      .catch(() => {
        if (!live || currentScope.current !== requestScope) return;
        setSelection({ scope: requestScope, theme: cached ?? DEFAULT_CHAT_THEME });
        setReadyScope(requestScope);
      });
    return () => {
      live = false;
    };
  }, [identity.id, identity.revision, read]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== cacheKey(identity.id ?? null) || !isChatThemeKey(event.newValue)) return;
      if (scope) setSelection({ scope, theme: event.newValue });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [identity.id, scope]);

  const setTheme = useCallback(
    async (next: ChatThemeKey) => {
      if (!CHAT_THEME_KEYS.includes(next) || identity.id === undefined || !scope) return;
      setSelection({ scope, theme: next });
      setNote(null);
      cacheTheme(identity.id, next);
      if (!identity.id) return;
      const startedScope = scope;
      saves.current = saves.current
        .catch(() => undefined)
        .then(async () => {
          if (currentScope.current !== startedScope) return;
          try {
            await save({ data: next });
          } catch {
            if (currentScope.current === startedScope)
              setNote("Theme applied in this browser. Your account preference could not be saved.");
          }
        });
      await saves.current;
    },
    [identity.id, scope, save],
  );

  return (
    <ChatThemeContext.Provider value={{ theme, ready, setTheme }}>
      {children}
      {note ? (
        <p className="chat-theme-save-note" role="status">
          {note}
        </p>
      ) : null}
    </ChatThemeContext.Provider>
  );
}

export function useChatTheme() {
  return useContext(ChatThemeContext);
}

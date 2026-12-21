import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CHAT_THEMES } from "@/lib/chat-themes";
import { useChatTheme } from "./chat-theme-context";
import { ChatThemeIcon } from "./chat-theme-icons";

export function ChatThemePicker() {
  const { theme, ready, setTheme } = useChatTheme();
  const activeTheme = CHAT_THEMES.find((item) => item.key === theme) ?? CHAT_THEMES[0]!;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="chat-theme-trigger"
          aria-label="Choose Yaarzo theme"
          aria-description={`Current theme: ${activeTheme.name}`}
          title={`Current theme: ${activeTheme.name}`}
          disabled={!ready}
        >
          <ChatThemeIcon theme={activeTheme.key} iconClassName="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="chat-theme-picker max-h-[min(78dvh,680px)] w-[min(390px,calc(100vw-24px))] overflow-y-auto p-3"
        aria-label="Yaarzo themes"
        data-chat-theme={activeTheme.key}
      >
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <div>
            <h2 className="text-sm font-bold text-foreground">Yaarzo themes</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Your choice saves automatically.
            </p>
          </div>
          <ChatThemeIcon theme={activeTheme.key} iconClassName="size-4" />
        </div>
        <div className="chat-theme-options grid grid-cols-2 gap-2">
          {CHAT_THEMES.map((item) => {
            const active = item.key === activeTheme.key;
            return (
              <button
                key={item.key}
                type="button"
                className="chat-theme-option text-left"
                data-active={active}
                aria-pressed={active}
                onClick={() => void setTheme(item.key)}
              >
                <span
                  className="chat-theme-preview"
                  data-chat-theme={item.key}
                  style={{ background: item.gradient }}
                >
                  <span className="chat-theme-preview-panel" />
                  <span className="chat-theme-preview-line" />
                  <ChatThemeIcon theme={item.key} iconClassName="size-6" />
                  {active ? <Check className="chat-theme-preview-check" aria-hidden="true" /> : null}
                </span>
                <span className="chat-theme-option-title">
                  <span>{item.name}</span>
                  {active ? <span className="chat-theme-active-label">Active</span> : null}
                </span>
                <span className="chat-theme-option-description">{item.description}</span>
                <span className="chat-theme-included">Included</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

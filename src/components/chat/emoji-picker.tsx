import { SmilePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChatActionIcon } from "./chat-action-icon";
import { COMPOSER_EMOJI } from "@/lib/chat/composer-emoji";

export function EmojiPicker({
  disabled,
  open,
  onOpenChange,
  onSelect,
}: {
  disabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (emoji: string) => void;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label="Add emoji"
          title="Add emoji"
          className="shrink-0 text-muted-foreground"
        >
          <ChatActionIcon icon={SmilePlus} purpose="Emoji" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-72 max-w-[calc(100vw-24px)] p-2"
        aria-label="Emoji picker"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <div className="grid grid-cols-7 gap-1">
          {COMPOSER_EMOJI.map((emoji) => (
            <Button
              key={emoji}
              type="button"
              variant="ghost"
              size="icon"
              aria-label={emoji}
              className="size-8 text-lg"
              onClick={() => {
                onSelect(emoji);
                onOpenChange(false);
              }}
            >
              {emoji}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

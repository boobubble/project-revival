import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  id: null as string | null | undefined,
  read: vi.fn(),
  save: vi.fn(),
}));

vi.mock("@/lib/social/identity", () => ({
  useSocialIdentity: () => ({ id: mock.id, revision: 1 }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/chat-theme.functions", () => ({
  getUserChatTheme: mock.read,
  saveUserChatTheme: mock.save,
}));

import { ChatThemeProvider } from "@/components/chat/chat-theme-context";
import { ChatThemePicker } from "@/components/chat/chat-theme-picker";
import { CHAT_THEMES, DEFAULT_CHAT_THEME, isChatThemeKey } from "@/lib/chat-themes";

function ChatThemeFixture({ page = "feed" }: { page?: string }) {
  return (
    <ChatThemeProvider>
      <div className="yaarzo-app" data-page={page}>
        <ChatThemePicker />
      </div>
    </ChatThemeProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset["yaarzoTheme"];
  delete document.documentElement.dataset["yaarzoThemeVariant"];
  delete document.documentElement.dataset["yaarzoAppearance"];
  document.documentElement.style.removeProperty("--yaarzo-theme-accent");
  document.documentElement.style.removeProperty("--yaarzo-theme-gradient");
  mock.id = null;
  mock.read.mockResolvedValue({ theme: null });
  mock.save.mockResolvedValue({ saved: true });
});
afterEach(cleanup);

describe("Emergent V2 chat themes", () => {
  it("keeps the eight original themes and adds two cinematic layouts", () => {
    expect(CHAT_THEMES.map(({ key }) => key)).toEqual([
      "boobubble_default_chat",
      "discord",
      "yahoo_messenger",
      "whatsapp",
      "cyber_neon",
      "minimal_modern",
      "vip_gold",
      "gaming_arena",
      "gta_city_nights",
      "haunted_nights",
    ]);
    expect(CHAT_THEMES.find(({ key }) => key === DEFAULT_CHAT_THEME)?.name).toBe(
      "BooBubble Default Chat",
    );
    expect(CHAT_THEMES.find(({ key }) => key === "yahoo_messenger")?.variant).toBe("classic");
    expect(CHAT_THEMES.find(({ key }) => key === "vip_gold")?.variant).toBe("classic");
    expect(CHAT_THEMES.find(({ key }) => key === "minimal_modern")?.variant).toBe("square");
    expect(CHAT_THEMES.filter(({ variant }) => variant === "modern")).toHaveLength(6);
    expect(new Set(CHAT_THEMES.map(({ layout }) => layout)).size).toBe(10);
    expect(Object.fromEntries(CHAT_THEMES.map(({ key, layout }) => [key, layout]))).toEqual({
      boobubble_default_chat: "boobubble",
      discord: "channels",
      yahoo_messenger: "messenger",
      whatsapp: "conversation",
      cyber_neon: "neon",
      minimal_modern: "minimal",
      vip_gold: "luxury",
      gaming_arena: "arena",
      gta_city_nights: "city",
      haunted_nights: "haunted",
    });
    for (const theme of CHAT_THEMES) {
      expect(theme.roomKicker.length).toBeGreaterThan(0);
      expect(theme.membersTitle.length).toBeGreaterThan(0);
      expect(theme.composerLabel.length).toBeGreaterThan(0);
    }
  });

  it("rejects unknown theme identifiers", () => {
    expect(isChatThemeKey("gaming_arena")).toBe(true);
    expect(isChatThemeKey("old_emergent_skin")).toBe(false);
    expect(isChatThemeKey(null)).toBe(false);
  });

  it("shows ten distinct theme glyphs in previews and updates the selected icon", async () => {
    render(<ChatThemeFixture />);
    const open = screen.getByRole("button", { name: "Choose Yaarzo theme" });
    await waitFor(() => expect(open).toBeEnabled());
    expect(open.querySelector("[data-chat-theme-icon]")).toHaveAttribute(
      "data-chat-theme-icon",
      "boobubble_default_chat",
    );
    fireEvent.click(open);
    await screen.findByText("Gaming Arena", { exact: true });
    const icons = document.querySelectorAll<HTMLElement>(
      ".chat-theme-preview [data-chat-theme-icon]",
    );
    expect(Array.from(icons).map((icon) => icon.dataset["chatThemeIcon"])).toEqual(
      CHAT_THEMES.map(({ key }) => key),
    );
    expect(new Set(Array.from(icons).map((icon) => icon.innerHTML)).size).toBe(10);
    fireEvent.click(screen.getByText("Cyber Neon", { exact: true }));
    await waitFor(() =>
      expect(open.querySelector("[data-chat-theme-icon]")).toHaveAttribute(
        "data-chat-theme-icon",
        "cyber_neon",
      ),
    );
  });

  it("applies the guest choice immediately and retains it in browser storage", async () => {
    document.documentElement.dataset["yaarzoAppearance"] = "light";
    const view = render(<ChatThemeFixture />);
    const open = screen.getByRole("button", { name: "Choose Yaarzo theme" });
    await waitFor(() => expect(open).toBeEnabled());
    fireEvent.click(open);
    const optionLabel = await screen.findByText("Discord", { exact: true });
    const option = optionLabel.closest("button");
    expect(option).not.toBeNull();
    fireEvent.click(optionLabel);
    expect(option).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("yaarzo:chatroom-theme:guest")).toBe("discord");
    expect(document.documentElement.dataset["yaarzoTheme"]).toBe("discord");
    expect(document.documentElement.dataset["yaarzoAppearance"]).toBe("light");
    expect(mock.save).not.toHaveBeenCalled();
    view.rerender(<ChatThemeFixture page="poetry" />);
    expect(document.querySelector(".yaarzo-app")).toHaveAttribute("data-page", "poetry");
    expect(document.documentElement.dataset["yaarzoTheme"]).toBe("discord");
    cleanup();
    render(<ChatThemeFixture page="messages" />);
    const reopened = screen.getByRole("button", { name: "Choose Yaarzo theme" });
    await waitFor(() => expect(reopened).toBeEnabled());
    fireEvent.click(reopened);
    const loadedDiscord = await screen.findByText("Discord", { exact: true });
    expect(loadedDiscord.closest("button")).toHaveAttribute("aria-pressed", "true");
  });

  it.each(["gta_city_nights", "haunted_nights"] as const)(
    "persists and restores %s for guests",
    async (theme) => {
      render(<ChatThemeFixture />);
      const open = screen.getByRole("button", { name: "Choose Yaarzo theme" });
      await waitFor(() => expect(open).toBeEnabled());
      fireEvent.click(open);
      const name = CHAT_THEMES.find((item) => item.key === theme)!.name;
      fireEvent.click(await screen.findByText(name, { exact: true }));
      expect(localStorage.getItem("yaarzo:chatroom-theme:guest")).toBe(theme);
      expect(document.documentElement.dataset["yaarzoTheme"]).toBe(theme);
      cleanup();
      render(<ChatThemeFixture />);
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Choose Yaarzo theme" })).toBeEnabled(),
      );
      expect(document.documentElement.dataset["yaarzoTheme"]).toBe(theme);
    },
  );

  it("loads and saves the signed-in user's selection through the verified preference service", async () => {
    mock.id = "user-a";
    mock.read.mockResolvedValue({ theme: "yahoo_messenger" });
    render(<ChatThemeFixture />);
    const open = screen.getByRole("button", { name: "Choose Yaarzo theme" });
    await waitFor(() => expect(open).toBeEnabled());
    fireEvent.click(open);
    const yahoo = (await screen.findByText("Yahoo Messenger", { exact: true })).closest("button");
    expect(yahoo).not.toBeNull();
    expect(yahoo).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByText("WhatsApp", { exact: true }));
    await waitFor(() => expect(mock.save).toHaveBeenCalledWith({ data: "whatsapp" }));
    expect(localStorage.getItem("yaarzo:chatroom-theme:user-a")).toBe("whatsapp");
  });
});

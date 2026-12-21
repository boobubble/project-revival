import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CinematicChatScene } from "@/components/chat/cinematic-chat-scene";

afterEach(cleanup);
describe("cinematic scene motion", () => {
  it.each(["gta_city_nights", "haunted_nights"] as const)(
    "lets the reader pause and resume %s",
    (theme) => {
      render(<CinematicChatScene theme={theme} />);
      const region = screen.getByRole("region");
      expect(region).toHaveAttribute("data-paused", "false");
      fireEvent.click(screen.getByRole("button", { name: "Pause scene animation" }));
      expect(region).toHaveAttribute("data-paused", "true");
      fireEvent.click(screen.getByRole("button", { name: "Play scene animation" }));
      expect(region).toHaveAttribute("data-paused", "false");
    },
  );
});

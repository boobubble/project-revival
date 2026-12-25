import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => ({ id: "member" }) }));
vi.mock("@/lib/social/radio.functions", () => ({
  listRadioStations: mock.list,
  saveRadioStation: mock.save,
}));
import { RadioWorkspace } from "@/components/social/radio-workspace";
const station = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Fixture station",
  streamUrl: "https://fixture.example/audio.mp3",
  enabled: true,
  version: 1,
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.list.mockResolvedValue([]);
});
function show() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RadioWorkspace />
    </QueryClientProvider>,
  );
}
it("empty catalog never fabricates a station or playback", async () => {
  show();
  expect(
    await screen.findByText("No authorized radio stations have been configured."),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Stop radio" })).toBeNull();
});
it("play/buffer/failure reflect audio events and preload is disabled", async () => {
  mock.list.mockResolvedValue([station]);
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Listen to Fixture station" }));
  const audio = screen.getByLabelText("Radio player · Fixture station");
  expect(audio).toHaveAttribute("preload", "none");
  fireEvent.playing(audio);
  expect(screen.getByText("Playing", { exact: true })).toBeVisible();
  fireEvent.waiting(audio);
  expect(screen.getByText("Buffering", { exact: true })).toBeVisible();
  fireEvent.error(audio);
  expect(screen.getByRole("alert")).toHaveTextContent("could not be played");
});

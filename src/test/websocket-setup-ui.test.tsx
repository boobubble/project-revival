import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { WebSocketSetup } from "@/components/admin/websocket-setup";
import type { EndpointSettings } from "@/lib/system/contracts";
const mocks = vi.hoisted(() => ({ check: vi.fn(), session: vi.fn(), probe: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/system/websocket-setup.functions", () => ({ checkWebSocketSetup: mocks.check }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: mocks.session } },
}));
vi.mock("@/lib/system/websocket-setup", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/system/websocket-setup")>()),
  probeGateway: mocks.probe,
}));
const input: EndpointSettings = {
  identifier: "websocket",
  url: "wss://ws.example.com/chat",
  healthUrl: "https://ws.example.com/health",
  allowedOrigins: ["https://example.com"],
  enabled: false,
  chatEnabled: false,
  guests: false,
  timeoutMs: 1000,
  reconnect: true,
  expectedVersion: 0,
};
function show() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <WebSocketSetup input={input} onDetect={vi.fn()} onChecks={vi.fn()} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("never sends an account token when trusted HTTPS health fails", async () => {
  mocks.check.mockResolvedValue([{ name: "Gateway health", status: "failure", detail: "failed" }]);
  show();
  fireEvent.click(screen.getByRole("button", { name: "Connect / Reconnect" }));
  await screen.findByText("HTTPS health check failed. No authentication token was sent.");
  expect(mocks.session).not.toHaveBeenCalled();
  expect(mocks.probe).not.toHaveBeenCalled();
});
it("only reports authenticated status after real probe succeeds and keeps production OFF", async () => {
  mocks.check.mockResolvedValue([{ name: "Gateway health", status: "success", detail: "ok" }]);
  mocks.session.mockResolvedValue({
    data: { session: { access_token: "fixture-private", user: { id: "buyer" } } },
    error: null,
  });
  mocks.probe.mockResolvedValue("2026-12-21T07:00:00.000Z");
  show();
  fireEvent.click(screen.getByRole("button", { name: "Connect / Reconnect" }));
  await screen.findByText("Verified — read-only diagnostic");
  expect(screen.getByText("OFF — hosted acceptance required")).toBeInTheDocument();
  expect(screen.queryByText(/fixture-private/)).not.toBeInTheDocument();
  expect(mocks.check).toHaveBeenCalledWith({
    data: expect.objectContaining({ chatEnabled: false }),
  });
  mocks.probe.mockRejectedValue(new Error("Gateway rejected this account session."));
  fireEvent.click(screen.getByRole("button", { name: "Connect / Reconnect" }));
  await screen.findByText("Gateway rejected this account session.");
  await waitFor(() =>
    expect(screen.getByText("Not verified for this endpoint")).toBeInTheDocument(),
  );
});

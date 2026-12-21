import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CustomerInstallationSetup } from "@/components/admin/customer-installation-setup";
const mock = vi.hoisted(() => ({
  signup: vi.fn(),
  inspect: vi.fn(),
  install: vi.fn(),
  bootstrap: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children: React.ReactNode }) => <a {...rest}>{children}</a>,
}));
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => ({ id: null, revision: 0 }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signUp: mock.signup } } }));
vi.mock("@/lib/system/migration.functions", () => ({
  inspectCustomerDatabase: mock.inspect,
  installCustomerDatabase: mock.install,
  completeFirstAdministrator: mock.bootstrap,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function show(configured = true) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CustomerInstallationSetup
        status={{ mode: "independent", configured, installed: false, available: false }}
      />
    </QueryClientProvider>,
  );
}
describe("customer setup signup is not privilege bootstrap", () => {
  it("blocks signup without a configured customer connection", () => {
    show(false);
    expect(screen.queryByRole("button", { name: "Create owner account" })).not.toBeInTheDocument();
    expect(mock.signup).not.toHaveBeenCalled();
  });
  it("validates passwords before sending an Auth signup", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Administrator name"), {
      target: { value: "Test Owner" },
    });
    fireEvent.change(screen.getByLabelText("Administrator email"), {
      target: { value: "owner@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), {
      target: { value: "a-test-only-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "other-test-password" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Create owner account" }).closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords must match");
    expect(mock.signup).not.toHaveBeenCalled();
    expect(mock.bootstrap).not.toHaveBeenCalled();
  });
  it("requires email confirmation and never assigns roles during signup", async () => {
    mock.signup.mockResolvedValue({ data: { session: null }, error: null });
    show();
    fireEvent.change(screen.getByLabelText("Administrator name"), {
      target: { value: "Test Owner" },
    });
    fireEvent.change(screen.getByLabelText("Administrator email"), {
      target: { value: "owner@example.test" },
    });
    for (const label of ["Password", "Confirm password"])
      fireEvent.change(screen.getByLabelText(label, { exact: true }), {
        target: { value: "a-test-only-password" },
      });
    fireEvent.submit(screen.getByRole("button", { name: "Create owner account" }).closest("form")!);
    expect(await screen.findByRole("status")).toHaveTextContent("Check your email");
    expect(mock.signup).toHaveBeenCalledOnce();
    expect(mock.bootstrap).not.toHaveBeenCalled();
    expect(mock.install).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Password", { exact: true })).toHaveValue("");
  });
});

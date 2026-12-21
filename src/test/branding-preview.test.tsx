import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/social/identity", () => ({ useSocialIdentity: () => ({ id: null, revision: 1 }) }));
vi.mock("@/lib/branding.functions", () => ({ getBrandingAccess: vi.fn() }));
vi.mock("@/lib/favicon.functions", () => ({
  getAdminFavicon: vi.fn(),
  saveAdminFavicon: vi.fn(),
  resetAdminFavicon: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
import { LogoPreview } from "@/components/branding/branding-settings";
import { BrandLogo } from "@/components/branding/brand-logo";
import { DEFAULT_BRAND } from "@/lib/branding";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function imageFile(name: string) {
  const file = new File(["bytes"], name, { type: "image/png" });
  Object.defineProperty(file, "slice", {
    value: () => ({
      arrayBuffer: async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
    }),
  });
  return file;
}
describe("local logo preview", () => {
  it("keeps saving and restore disabled without approved persistence", () => {
    render(<LogoPreview />);
    expect(screen.getByRole("button", { name: "Save logo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Restore default logo" })).toBeDisabled();
  });
  it("previews, replaces and clears local files without changing the active logo", async () => {
    const create = vi.fn().mockReturnValueOnce("blob:first").mockReturnValueOnce("blob:second");
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        naturalWidth = 1200;
        naturalHeight = 200;
        decode = async () => {};
      },
    );
    const { container, unmount } = render(<LogoPreview />);
    const input = screen.getByLabelText(/PNG, JPEG or WebP/);
    fireEvent.change(input, { target: { files: [imageFile("wide.png")] } });
    await screen.findByText("wide.png");
    expect(container.querySelectorAll('img[src="blob:first"]')).toHaveLength(3);
    expect(container.querySelector("article")?.querySelector("img")).toHaveAttribute(
      "src",
      DEFAULT_BRAND.logoUrl,
    );
    fireEvent.change(input, { target: { files: [imageFile("replacement.png")] } });
    await screen.findByText("replacement.png");
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:first"));
    fireEvent.click(screen.getByRole("button", { name: "Clear preview" }));
    await waitFor(() => expect(container.querySelectorAll('img[src^="blob:"]')).toHaveLength(0));
    expect(container.querySelector("article")?.querySelector("img")).toHaveAttribute(
      "src",
      DEFAULT_BRAND.logoUrl,
    );
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:second"));
    unmount();
  });
  it("retains default branding if the image fails to load", () => {
    const { container } = render(<BrandLogo source="/broken.png" />);
    const img = container.querySelector("img");
    if (!img) throw new Error("Missing image");
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Yaarzo")).toBeVisible();
  });
});

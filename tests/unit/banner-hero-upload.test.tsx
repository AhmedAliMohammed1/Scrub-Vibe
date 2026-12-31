import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BannerForm } from "../../apps/admin/src/features/cms/banner-form";

const create = vi.hoisted(() => vi.fn(async (formData: FormData) => ({ success: Boolean(formData) })));
vi.mock("@/features/cms/actions", () => ({ createBannerAction: create, updateBannerAction: create }));

beforeAll(() => {
  URL.createObjectURL = () => "blob:preview";
});
afterEach(cleanup);

describe("banner form", () => {
  it("still sends the chosen photo after showing its preview", async () => {
    const { container } = render(<BannerForm locale="en" onClose={() => undefined} onSuccess={() => undefined} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], "hero.jpg", { type: "image/jpeg" })] },
    });
    expect(screen.getByAltText("Banner preview")).toBeTruthy();
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(container.querySelector('input[type="file"][name="image"]')).not.toBeNull();
  });
});

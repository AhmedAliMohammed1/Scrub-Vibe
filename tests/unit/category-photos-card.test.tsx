import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ position: vi.fn(async () => ({ success: true })), save: vi.fn(), remove: vi.fn() }));
vi.mock("@/features/cms/actions", () => ({
  positionCategoryPhotoAction: actions.position,
  saveCategoryPhotoAction: actions.save,
  removeCategoryPhotoAction: actions.remove,
}));

import { CategoryPhotosCard } from "../../apps/admin/src/features/cms/category-photos-card";

afterEach(() => {
  cleanup();
  actions.position.mockClear();
});

// A tall photo, 400 by 1000 pixels, in a box 400 by 500: 500 pixels of it are hidden below.
function startMoving() {
  render(<CategoryPhotosCard locale="en" photos={{ men: { path: "categories/men-1.webp", x: 50, y: 20 } }} />);
  const image = screen.getByAltText("Male scrubs photo");
  Object.defineProperty(image, "naturalWidth", { value: 400 });
  Object.defineProperty(image, "naturalHeight", { value: 1000 });
  image.parentElement!.getBoundingClientRect = () => ({ width: 400, height: 500 }) as DOMRect;
  fireEvent.click(screen.getByRole("button", { name: "Choose what shows" }));
  return { image, area: screen.getByRole("application", { name: "Drag the photo" }) };
}

// jsdom has no PointerEvent, which would drop the pointer's place.
const pointer = (target: Element, type: string, x: number, y: number) =>
  fireEvent(target, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));

describe("moving a category photo", () => {
  it("follows the drag: pulled up it shows more of the bottom, and it stops at the edges", () => {
    const { image, area } = startMoving();
    pointer(area, "pointerdown", 100, 300);
    pointer(area, "pointermove", 180, 200);
    // 100 of the 500 hidden pixels, and nothing is hidden across, so it does not move sideways.
    expect(image.style.objectPosition).toBe("50% 40%");
    pointer(area, "pointermove", 100, 900);
    expect(image.style.objectPosition).toBe("50% 0%");
    pointer(area, "pointerup", 100, 900);
    pointer(area, "pointermove", 100, 100);
    expect(image.style.objectPosition).toBe("50% 0%");
  });

  it("moves with the arrow keys and saves where it was left", async () => {
    const { area } = startMoving();
    expect(document.activeElement).toBe(area);
    fireEvent.keyDown(area, { key: "ArrowUp" });
    fireEvent.click(screen.getByRole("button", { name: "Save position" }));
    await waitFor(() => expect(actions.position).toHaveBeenCalledWith("men", 50, 25));
    await waitFor(() => expect(screen.queryByRole("application")).toBeNull());
  });

  it("goes back to the saved position on cancel", () => {
    const { image, area } = startMoving();
    fireEvent.keyDown(area, { key: "ArrowUp" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(image.style.objectPosition).toBe("50% 20%");
    expect(actions.position).not.toHaveBeenCalled();
  });
});

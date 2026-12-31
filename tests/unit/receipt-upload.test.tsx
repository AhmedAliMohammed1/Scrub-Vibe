import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { fitWithinPixels, prepareReceipt, RECEIPT_MAX_BYTES } from "@/features/checkout/receipt-image";
import { ReceiptUpload } from "@/features/checkout/receipt-upload";

afterEach(cleanup);

const image = (name = "receipt.png", type = "image/png", bytes = 3) =>
  new File([new Uint8Array(bytes)], name, { type });

function Harness() {
  const [file, setFile] = useState<File | null>(null);
  return <ReceiptUpload locale="en" label="Transfer receipt" file={file} onChange={setFile} />;
}

const choose = (container: HTMLElement, file: File) =>
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });

describe("receipt upload", () => {
  it("shows the chosen receipt and lets the shopper remove it", async () => {
    const { container } = render(<Harness />);
    choose(container, image());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Receipt added"));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByRole("button", { name: /Choose receipt screenshot/ })).toBeTruthy();
  });

  it("explains a wrong file and keeps the receipt already attached", async () => {
    const { container } = render(<Harness />);
    choose(container, image());
    await screen.findByRole("status");
    choose(container, image("notes.pdf", "application/pdf"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a JPG, PNG or WebP image.");
    expect(screen.getByText("receipt.png")).toBeTruthy();
  });

  it("refuses an empty file and one still over the limit", async () => {
    await expect(prepareReceipt(image("empty.png", "image/png", 0))).resolves.toEqual({ problem: "size" });
    await expect(
      prepareReceipt(image("huge.png", "image/png", RECEIPT_MAX_BYTES + 1)),
    ).resolves.toEqual({ problem: "size" });
  });

  it("scales large photos down by area and leaves small ones alone", () => {
    expect(fitWithinPixels(1170, 2532)).toEqual({ width: 1170, height: 2532 });
    const photo = fitWithinPixels(3000, 4000);
    expect(photo.width * photo.height).toBeLessThanOrEqual(3_510_000);
    expect(photo.width / photo.height).toBeCloseTo(0.75, 2);
  });
});

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { AnnouncementPopup } from "@/features/cms/announcement-popup";

const path = vi.hoisted(() => ({ current: "/en" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

const sale = {
  id: 7,
  version: "v1",
  text: "Free delivery till tomorrow",
  buttonText: null,
  href: "/en/shop",
  bgColor: "#073b36",
  textColor: "#ffffff",
  endsAt: null,
};

const wait = () => act(() => vi.advanceTimersByTime(1000));

describe("announcement pop-up", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    path.current = "/en";
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("opens after a short pause with the text and a button to the link", () => {
    render(<AnnouncementPopup locale="en" popups={[sale]} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    wait();
    expect(screen.getByRole("dialog").textContent).toContain(sale.text);
    expect(screen.getByRole("link", { name: "Shop now" }).getAttribute("href")).toBe("/en/shop");
  });

  it("stays closed once dismissed, until the announcement is edited", () => {
    const first = render(<AnnouncementPopup locale="en" popups={[sale]} />);
    wait();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();

    const second = render(<AnnouncementPopup locale="en" popups={[sale]} />);
    wait();
    expect(screen.queryByRole("dialog")).toBeNull();
    second.unmount();

    render(<AnnouncementPopup locale="en" popups={[{ ...sale, version: "v2" }]} />);
    wait();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes on Escape and lets the page scroll again", () => {
    render(<AnnouncementPopup locale="en" popups={[sale]} />);
    wait();
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("counts down in hours, minutes and seconds, then closes at the end time", () => {
    vi.setSystemTime(new Date("2027-01-01T10:00:00Z"));
    render(<AnnouncementPopup locale="en" popups={[{ ...sale, endsAt: "2027-01-02T12:00:05Z" }]} />);
    wait();
    expect(screen.getByRole("timer").textContent).toBe("26h00m04s");
    wait();
    expect(screen.getByRole("timer").textContent).toBe("26h00m03s");
    act(() => vi.advanceTimersByTime(26 * 3600 * 1000 + 3000));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("has no countdown without an end time, and skips one that has ended", () => {
    const first = render(<AnnouncementPopup locale="en" popups={[sale]} />);
    wait();
    expect(screen.queryByRole("timer")).toBeNull();
    first.unmount();

    render(<AnnouncementPopup locale="en" popups={[{ ...sale, endsAt: "2000-01-01T00:00:00Z" }]} />);
    wait();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("never opens during checkout", () => {
    path.current = "/ar/checkout";
    render(<AnnouncementPopup locale="ar" popups={[sale]} />);
    wait();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

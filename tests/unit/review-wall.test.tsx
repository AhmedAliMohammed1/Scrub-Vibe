import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewWall } from "@/features/review-wall/review-wall";
import type { WallReview } from "@/features/review-wall/types";

const review = (key: string, more: Partial<WallReview> = {}): WallReview => ({
  key, name: "", title: null, text: null, rating: null, imageUrl: null, videoUrl: null, verified: false, ...more,
});

describe("home page review strip", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows nothing when there are no reviews", () => {
    expect(render(<ReviewWall locale="ar" reviews={[]} />).container).toBeEmptyDOMElement();
  });

  it("shows words, a photo, or a video with its photo as the cover", () => {
    const { container } = render(
      <ReviewWall
        locale="en"
        reviews={[
          review("a", { text: "Great fabric", name: "Mona", rating: 5, verified: true }),
          review("b", { imageUrl: "/a.webp" }),
          review("c", { imageUrl: "/b.webp", videoUrl: "https://x.test/v.mp4" }),
        ]}
      />,
    );
    expect(screen.getByText("Great fabric")).toBeInTheDocument();
    expect(screen.getByText("Verified purchase")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "5 out of 5" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo from Scrub Vibe customer" })).toBeInTheDocument();
    expect(container.querySelectorAll("video")).toHaveLength(1);
    expect(container.querySelector("video")).toHaveAttribute("poster", "/b.webp");
  });

  it("waits while the keyboard is on an arrow", () => {
    vi.useFakeTimers();
    const move = vi.fn();
    HTMLElement.prototype.scrollBy = move;
    HTMLElement.prototype.scrollTo = move;
    render(<ReviewWall locale="en" reviews={[review("a", { text: "one" }), review("b", { text: "two" })]} />);
    const next = screen.getByRole("button", { name: "Next review" });
    // jsdom does not tell keyboard focus from a mouse click.
    next.matches = (selector: string) => selector === ":focus-visible";
    fireEvent.focus(next);
    vi.advanceTimersByTime(20000);
    expect(move).not.toHaveBeenCalled();
    fireEvent.blur(next);
    vi.advanceTimersByTime(4600);
    expect(move).toHaveBeenCalledTimes(1);
  });

  it("moves by itself until stopped", () => {
    vi.useFakeTimers();
    const move = vi.fn();
    HTMLElement.prototype.scrollBy = move;
    HTMLElement.prototype.scrollTo = move;
    render(<ReviewWall locale="en" reviews={[review("a", { text: "one" }), review("b", { text: "two" })]} />);
    vi.advanceTimersByTime(4600);
    expect(move).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Stop moving" }));
    vi.advanceTimersByTime(20000);
    expect(move).toHaveBeenCalledTimes(1);
  });
});

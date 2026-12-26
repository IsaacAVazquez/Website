import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { useScrollSafeSlider } from "../useScrollSafeSlider";

function Rating() {
  const [rating, setRating] = useState<number | null>(null);
  return (
    <>
      <input
        type="range"
        aria-label="Rating"
        max={10}
        value={rating ?? 0}
        onChange={(event) => setRating(Number(event.target.value))}
        {...useScrollSafeSlider(rating, setRating)}
      />
      <output>{rating === null ? "Not rated" : rating}</output>
    </>
  );
}

function touch(to: number, end: "pointerUp" | "pointerCancel") {
  const slider = screen.getByRole("slider");
  fireEvent.pointerDown(slider);
  fireEvent.change(slider, { target: { value: String(to) } });
  fireEvent[end](slider);
}

describe("useScrollSafeSlider", () => {
  it("puts back what was there when the browser takes the touch for a scroll", () => {
    render(<Rating />);
    touch(3, "pointerCancel");
    expect(screen.getByText("Not rated")).toBeInTheDocument();
  });

  it("keeps a value the reader set, and goes back to it after a later scroll", () => {
    render(<Rating />);
    touch(7, "pointerUp");
    expect(screen.getByText("7")).toBeInTheDocument();
    touch(2, "pointerCancel");
    expect(screen.getByText("7")).toBeInTheDocument();
  });
});

import type { ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Catalog97FrameLink } from "../Catalog97FrameLink";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ prefetch, ...props }: ComponentProps<"a"> & { prefetch?: unknown }) => (
    <a {...props} data-prefetch={String(prefetch)} />
  ),
}));

describe("Catalog97FrameLink", () => {
  it.each(["mouseEnter", "focus", "touchStart"] as const)("fetches ahead from the first %s, and not before", (event) => {
    render(<Catalog97FrameLink href="/writing">Writing</Catalog97FrameLink>);
    const link = screen.getByRole("link", { name: "Writing" });

    expect(link).toHaveAttribute("data-prefetch", "false");
    fireEvent[event](link);
    expect(link).toHaveAttribute("data-prefetch", "auto");
  });
});

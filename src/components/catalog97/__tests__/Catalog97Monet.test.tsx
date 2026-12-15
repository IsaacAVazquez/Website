import fs from "fs";
import { render } from "@testing-library/react";
import { Catalog97Monet } from "../Catalog97Monet";

describe("Catalog97Monet on Monet's birthday", () => {
  afterEach(() => {
    jest.useRealTimers();
    delete document.documentElement.dataset.c97MonetDay;
  });

  it.each([
    ["14 November", new Date(2026, 10, 14, 9), "true"],
    ["15 November", new Date(2026, 10, 15, 9), undefined],
    ["14 October", new Date(2026, 9, 14, 9), undefined],
  ])("on %s the root reads %s", (_day, now, expected) => {
    jest.useFakeTimers().setSystemTime(now);
    render(<Catalog97Monet />);
    expect(document.documentElement.dataset.c97MonetDay).toBe(expected);
  });

  it("has a rule in catalog97.css that paints the name from that attribute", () => {
    const css = fs.readFileSync("src/app/catalog97.css", "utf8");
    expect(css).toContain(":root[data-c97-monet-day] .c97-header-brand");
  });
});

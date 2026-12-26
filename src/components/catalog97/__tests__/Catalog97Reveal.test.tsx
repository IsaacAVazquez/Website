import { render, screen } from "@testing-library/react";
import { Catalog97Reveal } from "@/components/catalog97/Catalog97Reveal";

const page = (
  <main>
    <img alt="Plate" loading="lazy" src="/plate.jpg" />
    <Catalog97Reveal />
  </main>
);
const plate = () => screen.getByRole<HTMLImageElement>("img", { name: "Plate" });

it("asks for the lazy pictures at once on a loaded page, and after the load event on one still loading", () => {
  const { unmount } = render(page);
  expect(plate().loading).toBe("eager");
  unmount();

  const readyState = jest.spyOn(document, "readyState", "get").mockReturnValue("interactive");
  render(page);
  expect(plate().loading).not.toBe("eager");
  window.dispatchEvent(new Event("load"));
  expect(plate().loading).toBe("eager");
  readyState.mockRestore();
});

import { act, renderHook } from "@testing-library/react";
import { useStatusLine } from "../useStatusLine";

it("changes its text for every sentence, a repeated one included", () => {
  const { result } = renderHook(() => useStatusLine());
  const heard = ["Added Barolo.", "Added Barolo.", "Added Barolo.", "Deleted Barolo."].map((sentence) => {
    act(() => result.current[1](sentence));
    return result.current[0];
  });

  heard.slice(1).forEach((text, index) => expect(text).not.toBe(heard[index]));
  expect(heard.map((text) => text.trim())).toEqual([
    "Added Barolo.",
    "Added Barolo.",
    "Added Barolo.",
    "Deleted Barolo.",
  ]);
});

it("stays empty when it is emptied twice", () => {
  const { result } = renderHook(() => useStatusLine());
  for (const text of ["Added Barolo.", "", ""]) act(() => result.current[1](text));
  expect(result.current[0]).toBe("");
});

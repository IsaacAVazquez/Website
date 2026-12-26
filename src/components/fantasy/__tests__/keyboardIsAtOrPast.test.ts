import { keyboardIsAtOrPast } from "../keyboardIsAtOrPast";

it("is true from the element on, and false above it or with nothing focused", () => {
  document.body.innerHTML = "<button>Row</button><button>Load more</button><button>Footer</button>";
  const [row, more, footer] = Array.from(document.querySelectorAll("button"));

  expect(keyboardIsAtOrPast(more)).toBe(false);
  row.focus();
  expect(keyboardIsAtOrPast(more)).toBe(false);
  more.focus();
  expect(keyboardIsAtOrPast(more)).toBe(true);
  footer.focus();
  expect(keyboardIsAtOrPast(more)).toBe(true);
});

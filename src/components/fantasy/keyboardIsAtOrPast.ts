/**
 * True while the keyboard's focus is on this element, inside it, or after it in the page.
 * A list that extends itself waits then, since rows added above that focus push it off the
 * screen, and the last of them take the "Load more" button away from under it.
 */
export function keyboardIsAtOrPast(element: Element): boolean {
  const focused = document.activeElement;
  if (!focused?.matches(":focus-visible")) return false;
  return (
    focused === element ||
    (element.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  );
}

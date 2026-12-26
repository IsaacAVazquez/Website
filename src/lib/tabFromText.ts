/**
 * Keeps Tab where the reader is in Firefox. After a click on text inside an element with a
 * tabindex of -1, such as a heading that takes focus by script, that browser sends the next Tab
 * to the top of the page, unless the selection the click left there goes first. The page's own
 * `main` has the same tabindex and no such fault, and there the selection is where Tab starts.
 */
export function tabFromText(): () => void {
  function handleKeyDown(event: KeyboardEvent) {
    const held = document.activeElement;
    const selection = window.getSelection();
    if (
      event.key === "Tab" &&
      held?.matches('[tabindex="-1"]:not(main)') &&
      held.contains(selection?.anchorNode ?? null)
    ) {
      selection?.removeAllRanges();
    }
  }
  document.addEventListener("keydown", handleKeyDown);
  return () => document.removeEventListener("keydown", handleKeyDown);
}

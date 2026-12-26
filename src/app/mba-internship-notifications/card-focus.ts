/** The id each pipeline card prints, so a card that changes column can be found where it lands. */
export const cardDomId = (applicationId: string) => `application-${applicationId}`;

/**
 * Runs an edit that can take the focused control off the page with its card, then puts focus on
 * the card's status select in its new column, else on the next or the previous card's, else on the
 * board. After a tap or a click the card's title takes it, since an iPhone opens a menu that is handed
 * focus, and the page stays where it is. Returns what the edit returned.
 */
export function keepCardFocus<T>(applicationId: string, edit: () => T): T {
  const card = document.getElementById(cardDomId(applicationId));
  const neighbours = [card?.nextElementSibling, card?.previousElementSibling];
  const preventScroll = !document.activeElement?.matches(":focus-visible");
  const result = edit();
  requestAnimationFrame(() => {
    // The wrapper outlasts the board, which goes with its last card.
    const board =
      document.querySelector<HTMLElement>(".mba-board") ??
      document.querySelector<HTMLElement>(".mba-board-wrap");
    // Focus that is still on a control, such as the button that opened the dialog, stays there.
    if (!board || !document.activeElement?.contains(board)) return;
    const next = [document.getElementById(cardDomId(applicationId)), ...neighbours].find(
      (element) => element?.isConnected && element.matches(".mba-card")
    );
    (next?.querySelector<HTMLElement>(preventScroll ? ".mba-job-title" : "select") ?? board).focus({ preventScroll });
  });
  return result;
}

/** The last "Show more" goes with its press, so focus moves to the title of the first card it added. */
export function focusAddedCard(list: Element | null, index: number) {
  requestAnimationFrame(() => list?.querySelectorAll<HTMLElement>("h3")[index]?.focus());
}

/**
 * A row that is about to go hands focus to the title of the next row, else of the previous one,
 * else to the fallback. A title, since a second Enter on it does nothing.
 */
export function passFocus(row: Element | null, fallback: HTMLElement | null) {
  const neighbour = row?.nextElementSibling ?? row?.previousElementSibling;
  (neighbour?.querySelector<HTMLElement>('[tabindex="-1"]') ?? fallback)?.focus();
}

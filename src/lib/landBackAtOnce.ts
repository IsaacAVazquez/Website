/**
 * Puts the page back at once on Back and Forward. Firefox glides there under the site's
 * `scroll-behavior: smooth`, and on a long page that was still filling in, the glide stopped
 * short. A link within the page fires `popstate` too, with no state, and keeps its glide.
 */
export function landBackAtOnce(): () => void {
  const root = document.documentElement;
  let timer: ReturnType<typeof setTimeout>;
  function handlePopState(event: PopStateEvent) {
    if (!event.state) return;
    clearTimeout(timer);
    root.style.scrollBehavior = "auto";
    // Firefox scrolls by the style it last worked out, so this has it work out the new one.
    void getComputedStyle(root).scrollBehavior;
    timer = setTimeout(() => { root.style.scrollBehavior = ""; }, 100);
  }
  window.addEventListener("popstate", handlePopState);
  return () => window.removeEventListener("popstate", handlePopState);
}

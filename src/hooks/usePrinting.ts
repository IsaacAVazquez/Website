import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * True while the page prints. A drawing sized by a ResizeObserver needs it, since the observer hears
 * nothing of a print. The page is drawn again before the browser lays out the sheet.
 */
export function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  return printing;
}

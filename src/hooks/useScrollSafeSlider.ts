import { useRef } from "react";

/**
 * Handlers for a range input that a page scroll can't change. Chrome's engine moves the thumb as
 * soon as a finger lands on the track, and cancels the pointer once it knows the touch is a scroll.
 * `value` is the state the slider edits, and it goes back as it was before the touch.
 */
export function useScrollSafeSlider<T>(value: T, restore: (value: T) => void) {
  const beforeTouch = useRef(value);
  return {
    onPointerDown: () => {
      beforeTouch.current = value;
    },
    onPointerCancel: () => restore(beforeTouch.current),
  };
}

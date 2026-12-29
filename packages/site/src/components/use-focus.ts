import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Puts the cursor in a box that has just appeared because the person asked for it. */
export function useFocus<Box extends HTMLElement>(wanted = false): RefObject<Box | null> {
  const box = useRef<Box>(null);
  useEffect(() => {
    if (wanted) box.current?.focus();
  }, [wanted]);
  return box;
}

import { useEffect } from 'preact/hooks';

/** Tells when Back returns to this page as it was left, which some browsers do without loading it. */
export function useBackAgain(tell: () => void): void {
  useEffect(() => {
    const shown = ({ persisted }: PageTransitionEvent) => {
      if (persisted) tell();
    };
    addEventListener('pageshow', shown);
    return () => removeEventListener('pageshow', shown);
  }, [tell]);
}

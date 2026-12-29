import { useEffect, useState } from 'preact/hooks';
import { dateOf } from '../format/time.ts';
import { useServices } from '../services.ts';

const EVERY_MS = 60_000;
const now = (): string => dateOf(Date.now());

/** The calendar day it is, also on a screen left open overnight or opened again days later. */
export function useToday(): string {
  const { platform } = useServices();
  const [today, setToday] = useState(now);
  useEffect(() => {
    const look = () => setToday(now);
    const timer = setInterval(look, EVERY_MS);
    // A sleeping device runs no timers.
    const stopListening = platform.on('app.foreground', look);
    return () => {
      clearInterval(timer);
      stopListening();
    };
  }, [platform]);
  return today;
}

import { useState } from 'preact/hooks';
import shopping from '../config/shopping.json';
import { count } from '../format/words.ts';
import type { Outcome } from '../platform/types.ts';
import { useServices } from '../services.ts';

export interface Reminders {
  list: string;
  sending: boolean;
  /** What came of it: how many went, or why none did. */
  said: string | null;
  /** The list to copy, on a device that has no reminders to write to. */
  asText: string | null;
  /** Answers whether they were added. */
  send: (items: string[]) => Promise<boolean>;
  /** Puts away what came of the last time. */
  clear: () => void;
}

export const whatCameOfIt = (outcome: Outcome<{ added: number }>, list: string): string =>
  outcome.ok
    ? `${count(outcome.value.added, 'item')} added to ${list}.`
    : `${outcome.message} Copy the list instead.`;

/** Sends the list to the device's reminders, one each. */
export function useReminders(): Reminders {
  const { platform } = useServices();
  const list = shopping.remindersList;
  const [sending, setSending] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [asText, setAsText] = useState<string | null>(null);

  async function send(items: string[]): Promise<boolean> {
    setSending(true);
    const outcome = await platform.addReminders(list, items);
    setSending(false);
    setAsText(outcome.ok ? null : items.join('\n'));
    setSaid(whatCameOfIt(outcome, list));
    return outcome.ok;
  }

  const clear = (): void => {
    setAsText(null);
    setSaid(null);
  };
  return { list, sending, said, asText, send, clear };
}

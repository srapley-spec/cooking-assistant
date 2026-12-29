import { useState } from 'preact/hooks';
import type { HandOffCardProps, VoiceAssistant } from '../components/hand-off-card.tsx';
import assistants from '../config/voice-assistants.json';
import { useServices } from '../services.ts';

const NOT_OPENED = 'It would not open from here. Open it yourself and start with the words above.';

export type HandOff = Pick<
  HandOffCardProps,
  'assistants' | 'open' | 'away' | 'back' | 'problem' | 'say'
>;

/** The opening words go in the address. Whether an assistant takes them is unverified (test T9). */
export function addressFor(id: string, say: string): string | null {
  const assistant = assistants.find((one) => one.id === id);
  if (!assistant) return null;
  const address = new URL(assistant.address);
  address.searchParams.set(assistant.wordsIn, say);
  return address.href;
}

export function useHandOff(say: string, onBack?: () => void): HandOff {
  const { platform } = useServices();
  const [away, setAway] = useState<VoiceAssistant | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function open(assistant: VoiceAssistant): Promise<void> {
    const address = addressFor(assistant.id, say);
    if (address === null) return;
    setAway(assistant);
    const outcome = await platform.openExternal(address);
    setProblem(outcome.ok && outcome.value.opened ? null : NOT_OPENED);
  }

  return {
    say,
    assistants,
    open: (assistant) => void open(assistant),
    away,
    back: () => {
      setAway(null);
      setProblem(null);
      onBack?.();
    },
    problem,
  };
}

import type { AssistantReply } from '@cooking-assistant/core';
import { count, inWords } from '../format/words.ts';
import type { ProblemWords } from '../loading/problem-text.ts';

export const ASSISTANT_PROBLEMS: ProblemWords = {
  invalid: 'The assistant could not make sense of that. Try saying it another way.',
  unavailable: 'The assistant is not available. Everything else still works.',
  offline: 'No answer came back. Check the connection and send it again.',
};

const NO_PROPOSALS = 'It suggested no changes. Try saying it another way.';

/** For changes that are saved together, once each has been looked at. */
export function describeChanges({ proposals = [], answer }: AssistantReply): string {
  if (proposals.length === 0) return answer ?? NO_PROPOSALS;
  const summary = `${count(proposals.length, 'change')} to check. Reject any you do not want, then save.`;
  return answer ? `${answer} ${summary}` : summary;
}

/** For a draft, which the changes are already in. */
export const describeDraftChange = ({ draft, answer }: AssistantReply): string =>
  [answer, draft ? 'Done. What changed is listed below.' : undefined].filter(Boolean).join(' ') ||
  NO_PROPOSALS;

/** "2 changes to check on this screen", and what it heard you say when there is some of that. */
export function describeProposals({ proposals = [], answer }: AssistantReply): string {
  if (proposals.length === 0) return answer ?? NO_PROPOSALS;
  const said = proposals.filter(({ kind }) => kind === 'feedback').length;
  const changes = proposals.length - said;
  const parts = [
    said > 0 && `${count(said, 'thing')} you said`,
    changes > 0 && count(changes, 'change'),
  ].filter((part) => part !== false);
  const summary = `${inWords(parts)} to check on this screen. Accept or reject each one.`;
  return answer ? `${answer} ${summary}` : summary;
}

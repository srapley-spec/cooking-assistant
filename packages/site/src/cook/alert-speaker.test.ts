import { expect, test, vi } from 'vitest';
import { failed, succeeded, type Outcome } from '../platform/index.ts';
import { AlertSpeaker } from './alert-speaker.ts';

const at = (second: number) => new Date(Date.UTC(2027, 0, 3, 12, 0, second)).toISOString();
const alert = (over: object = {}) => ({
  id: 'a-1',
  text: 'Take it out.',
  due: at(10),
  stepIds: ['a'],
  spokenBy: null,
  ...over,
});

function invent(outcome: Outcome<{ spoke: boolean }> = succeeded({ spoke: true }), aloud = true) {
  const speak = vi.fn(() => Promise.resolve(outcome));
  const reportSpoken = vi.fn(() => Promise.resolve());
  const chime = vi.fn(() => Promise.resolve(succeeded(undefined)));
  const info = () =>
    Promise.resolve({
      ...{ bridge: null, app: null, device: 'browser' as const },
      ...{ notifications: 'unavailable' as const, reminders: 'unavailable' as const, aloud },
    });
  const speaker = new AlertSpeaker({ info, speak, chime }, { reportSpoken });
  const hear = async (second: number, alerts = [alert()]) => {
    speaker.hear({ id: 'c', now: at(second), alerts });
    // Lets what was started finish.
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { speak, chime, reportSpoken, hear };
}

test('an alert is said once, when it is due, and reported', async () => {
  const { speak, reportSpoken, hear } = invent();
  await hear(9);
  expect(speak).not.toHaveBeenCalled();
  await hear(10);
  await hear(11);
  expect(speak).toHaveBeenCalledExactlyOnceWith('a-1', 'Take it out.');
  expect(reportSpoken).toHaveBeenCalledExactlyOnceWith('c', 'a-1', 'browser');
});

test('with the voice off an alert makes one sound, says nothing and is not reported as said', async () => {
  const { speak, chime, reportSpoken, hear } = invent(undefined, false);
  await hear(10);
  await hear(11);
  expect(chime).toHaveBeenCalledOnce();
  expect(speak).not.toHaveBeenCalled();
  expect(reportSpoken).not.toHaveBeenCalled();
});

test.each([
  ['something else has said it', alert({ spokenBy: 'phone' }), 10],
  ['it is from before the page was opened', alert(), 59],
])('nothing is said when %s', async (_name, heard, second) => {
  const { speak, hear } = invent();
  await hear(second, [heard]);
  expect(speak).not.toHaveBeenCalled();
});

test.each([
  ['refuses to speak', failed<{ spoke: boolean }>('failed', 'not-allowed')],
  ['is interrupted', succeeded({ spoke: false })],
])('a browser that %s leaves the alert for the kitchen speaker', async (_name, outcome) => {
  const { reportSpoken, hear } = invent(outcome);
  await hear(10);
  expect(reportSpoken).not.toHaveBeenCalled();
});

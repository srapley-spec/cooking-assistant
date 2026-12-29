import type { CookState } from '@cooking-assistant/core';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import running from '../../../../tests/contracts/i2/states/running.json' with { type: 'json' };
import { ApiFailure, type ApiClient } from '../api/client.ts';
import { CookConnection } from './cook-connection.ts';
import { LocalCook } from './local-cook.ts';
import type { QueuedMark } from './mark-queue.ts';

const cook = running as CookState;
const HOUR = 3_600_000;
const mark = (stepId: string, as: QueuedMark['as'] = 'done'): QueuedMark => ({
  cook: cook.id,
  stepId,
  as,
  at: cook.now,
});

/** A device whose storage outlives its pages, and a Worker the test switches on and off. */
function invent() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  const markStep = vi.fn<ApiClient['markStep']>(() => Promise.resolve(cook));
  const openPage = () => {
    const local = new LocalCook(storage, { markStep });
    const never = () => new Promise<never>(() => undefined);
    const api = { activeCook: never, liveTicket: never, signOut: () => undefined };
    const connection = new CookConnection(api as never, () => {
      throw new Error('no socket');
    });
    const stop = local.follow(connection);
    return { local, connection, stop };
  };
  const refuse = (code: ApiFailure['code']) => markStep.mockRejectedValue(new ApiFailure(code, ''));
  return { values, markStep, openPage, refuse };
}

describe('marks made on this device', () => {
  test('one made with no signal waits, survives a new page, and is sent later', async () => {
    const { markStep, openPage, refuse } = invent();
    refuse('offline');
    const first = openPage();
    first.local.marks.add(mark('a'));
    expect(await first.local.marks.send(() => undefined)).toEqual([]);
    expect(first.local.marks.marks.value).toHaveLength(1);

    markStep.mockResolvedValue(cook);
    const accept = vi.fn();
    const second = openPage();
    await second.local.marks.send(accept);
    expect(markStep).toHaveBeenLastCalledWith(cook.id, 'a', 'done', cook.now);
    expect(accept).toHaveBeenCalledWith(cook);
    expect(openPage().local.marks.marks.value).toEqual([]);
  });

  test('they are sent in order, and only the last one for a step', async () => {
    const { markStep, openPage } = invent();
    const { marks } = openPage().local;
    for (const each of [mark('a'), mark('b'), mark('a', 'undo')]) marks.add(each);
    await marks.send(() => undefined);
    expect(markStep.mock.calls.map(([, step, as]) => [step, as])).toEqual([
      ['b', 'done'],
      ['a', 'undo'],
    ]);
  });

  test('one the Worker refuses is dropped and reported, and the rest still go', async () => {
    const { markStep, openPage } = invent();
    markStep.mockRejectedValueOnce(new ApiFailure('not-found', 'gone'));
    const { marks } = openPage().local;
    marks.add(mark('a'));
    marks.add(mark('b'));
    const refused = await marks.send(() => undefined);
    expect(refused.map(({ code }) => code)).toEqual(['not-found']);
    expect(marks.marks.value).toEqual([]);
    expect(markStep).toHaveBeenCalledTimes(2);
  });

  test('a step marked again while the first mark is on its way is sent again', async () => {
    const { markStep, openPage } = invent();
    const { marks } = openPage().local;
    markStep.mockImplementationOnce(() => {
      marks.add(mark('a', 'undo'));
      return Promise.resolve(cook);
    });
    marks.add(mark('a'));
    await marks.send(() => undefined);
    expect(markStep.mock.calls.map(([, , as]) => as)).toEqual(['done', 'undo']);
  });
});

describe('sending marks', () => {
  test.each(['unavailable', 'rate-limited', 'offline'] as const)(
    'one the Worker answers with "%s" is kept for another try',
    async (code) => {
      const { openPage, refuse } = invent();
      refuse(code);
      const { marks } = openPage().local;
      marks.add(mark('a'));
      expect(await marks.send(() => undefined)).toEqual([]);
      expect(marks.marks.value).toEqual([mark('a')]);
    },
  );

  test('two sends at once send each mark once', async () => {
    const { markStep, openPage } = invent();
    const { marks } = openPage().local;
    marks.add(mark('a'));
    await Promise.all([marks.send(() => undefined), marks.send(() => undefined)]);
    expect(markStep).toHaveBeenCalledTimes(1);
  });

  test('marks are only shown on the cook they were made in', () => {
    const { marks } = invent().openPage().local;
    marks.add(mark('a'));
    expect(marks.localMarks(cook.id)).toMatchObject([{ stepId: 'a', mark: { mark: 'done' } }]);
    expect(marks.localMarks('another')).toEqual([]);
  });
});

describe('the cook this device remembers', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test('a page opened with no signal shows the last state heard', () => {
    const { openPage } = invent();
    openPage().connection.accept(cook);
    expect(openPage().connection.state.value).toMatchObject({ link: 'connecting', cook });
  });

  test('yesterday’s cook is not shown as today’s', () => {
    const { openPage } = invent();
    openPage().connection.accept(cook);
    vi.advanceTimersByTime(25 * HOUR);
    expect(openPage().connection.state.value.cook).toBeNull();
  });

  test('nothing is left behind once the cook is over or the device is signed out', () => {
    const { values, openPage } = invent();
    const { local, connection } = openPage();
    connection.accept(cook);
    connection.accept({ ...cook, finished: true });
    expect(values.size).toBe(0);
    connection.accept(cook);
    local.marks.add(mark('a'));
    local.clear();
    expect(values.size).toBe(0);
  });

  test('a storage that is full or damaged does no harm', () => {
    const storage = {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => undefined,
    };
    const local = new LocalCook(storage, { markStep: () => Promise.resolve(cook) });
    expect(local.marks.marks.value).toEqual([]);
    expect(() => local.marks.add(mark('a'))).not.toThrow();
  });
});

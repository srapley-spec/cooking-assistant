/** A cupboard that keeps what is sent to it, as the Worker does. Everything in it is invented. */
import {
  keptCupboard,
  type Cupboard,
  type CupboardChange,
  type CupboardExit,
  type CupboardItem,
} from '@cooking-assistant/core';
import type { Page } from '@playwright/test';
import { cupboard } from '../fixtures/index.ts';
import { signedInWith } from './contract-worker.ts';
import { CONFLICT } from './invented-store.ts';

/** The day it is in every test, so that nothing gets older by itself. */
const NOW = '2031-01-05T12:00:00Z';

export interface InventedCupboard {
  list: Cupboard | null;
  changes: Map<string, CupboardChange>;
  /** While set, every change is refused as being out of date. */
  conflict: boolean;
  /** The next change is kept, but its answer never arrives. */
  loseAnswer: boolean;
}

interface Sent {
  id: string;
  thing: CupboardItem;
  revision: number;
  gone: CupboardExit | null;
}

/** Whether it was kept. Nothing is, when it was changed from an old copy. */
function keep({ changes }: InventedCupboard, path: string, body: Sent): boolean {
  const [, id = body.id, isGone] = /cupboard\/([^/]+)(\/gone)?$/.exec(path) ?? [];
  const was = changes.get(id) ?? { id, revision: 0, item: null, gone: null };
  const revision = was.revision + 1;
  if (isGone) changes.set(id, { ...was, revision, gone: body.gone });
  else if (path.endsWith('/cupboard') && changes.has(id)) return true;
  else if (path.endsWith('/cupboard') || body.revision === was.revision)
    changes.set(id, { id, revision, item: body.thing, gone: null });
  else return false;
  return true;
}

export async function inventCupboard(
  page: Page,
  list: Cupboard | null = cupboard,
): Promise<InventedCupboard> {
  await page.clock.setFixedTime(NOW);
  await signedInWith(page);
  const invented: InventedCupboard = {
    list,
    changes: new Map(),
    conflict: false,
    loseAnswer: false,
  };
  await page.route(/\/api\/v1\/private\/cupboard/, async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const isKept =
      request.method() === 'GET' ||
      (!invented.conflict && keep(invented, pathname, request.postDataJSON() as Sent));
    if (!isKept) return route.fulfill(CONFLICT);
    if (invented.loseAnswer && request.method() !== 'GET') {
      invented.loseAnswer = false;
      return route.abort();
    }
    const json = { v: 1, ...keptCupboard(invented.list, [...invented.changes.values()]) };
    return route.fulfill({ status: request.method() === 'POST' ? 201 : 200, json });
  });
  return invented;
}

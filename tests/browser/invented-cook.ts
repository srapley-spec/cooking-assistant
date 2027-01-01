/** A cook in progress, and a Worker that answers for it, so a screen can be tested by itself. */
import type { CookState, CookStep, ProbeCurve } from '@cooking-assistant/core';
import type { Page, WebSocketRoute } from '@playwright/test';

export const TOKEN = 'example-token';
export const CODE = 'example-household-code';
const COOK = 'example-cook';

const step = (id: string, over: Partial<CookStep>): CookStep => ({
  id: `example-roast/${id}`,
  recipeId: 'example-roast',
  text: id,
  start: '2027-01-03T14:47:00+00:00',
  end: '2027-01-03T14:52:00+00:00',
  kind: 'action',
  changed: false,
  estimated: false,
  status: 'not-started',
  ...over,
});

export const inventCook = (): CookState => ({
  v: 1,
  id: COOK,
  mode: 'home',
  degraded: false,
  finished: false,
  prepOnly: false,
  now: '2027-01-03T14:47:00+00:00',
  courses: [{ name: 'Main', serveAt: '2027-01-03T15:50:00+00:00' }],
  shiftMinutes: 0,
  behindMinutes: 0,
  problems: [],
  unconfirmed: [],
  steps: [
    step('turn', {
      text: 'Turn the example vegetables',
      status: 'due',
      equipment: 'main-oven',
      setting: { mode: 'fan', temperature: 200 },
      ingredients: [
        { id: 'oil', item: 'example oil', quantity: 2, unit: 'tbsp' },
        { id: 'salt', item: 'salt', amount: 'to taste' },
      ],
      method: ['Take the tray out.', 'Turn each piece once.', 'Put the tray back.'],
    }),
    step('rest', {
      text: 'Rest the example joint under foil',
      start: '2027-01-03T15:05:00+00:00',
      end: '2027-01-03T15:35:00+00:00',
      kind: 'hold',
    }),
  ],
  probes: [
    {
      number: 4,
      label: 'Example joint',
      value: 42.1,
      at: '2027-01-03T14:46:40+00:00',
      target: 48,
      forecast: { eta: '2027-01-03T14:59:00+00:00', ratePerMinute: 0.5, confidence: 'high' },
      stepId: 'example-roast/roast',
      behindMinutes: 0,
      holdSafety: null,
      stale: false,
    },
  ],
  ovens: [],
  alerts: [],
  speaker: { on: true },
  changes: [],
  rules: {
    overdueAfterMinutes: 2,
    hotHolding: { minimum: 50 },
    alerts: { title: 'Time to act', mergeWindowSeconds: 30 },
  },
});

export interface InventedWorker {
  cook: CookState | null;
  /** While false, the Worker cannot be reached. */
  online: boolean;
  /** Paths of the steps marked, with what each was marked as. */
  marks: { path: string; mark: string }[];
  /** Every other change asked for, as the end of its path and its body. */
  asked: { action: string; body: unknown }[];
  curves: ProbeCurve[];
  /** Sends the current state down the live connection. */
  tell: () => void;
  /** Ends the live connection, as losing the network does. */
  drop: () => Promise<void>;
}

/** Applies a mark the way the Worker would, so the screen sees its tap take effect. */
function applyMark(cook: CookState, path: string, mark: string): CookState {
  const steps = cook.steps.map((one): CookStep => {
    if (!path.endsWith(encodeURIComponent(one.id))) return one;
    if (mark !== 'done' && mark !== 'skipped') {
      const unmarked = { ...one, status: 'due' as const };
      delete unmarked.marked;
      return unmarked;
    }
    return { ...one, status: mark, marked: { mark, at: cook.now, by: 'shared' } };
  });
  return { ...cook, steps };
}

const placeOf = ({ id, finished }: CookState) => ({
  ...{ plan: 'example-plan', menu: 'example-lunch', name: 'Example lunch', date: '2031-01-05' },
  cook: { id, state: finished ? 'finished' : 'cooking' },
});

export interface Asked {
  method: string;
  path: string;
  body: Record<string, string> | null;
  signedIn: boolean;
}
export interface Answer {
  status?: number;
  json?: unknown;
}

export const REFUSED: Answer = {
  status: 401,
  json: { v: 1, error: { code: 'unauthorised', message: 'Not signed in' } },
};
const NOTHING: Answer = { status: 204 };

export function answerDevice({ path, body, signedIn }: Asked): Answer {
  if (path.endsWith('/me')) return signedIn ? NOTHING : REFUSED;
  if (body?.['code'] !== CODE) return REFUSED;
  return { json: { v: 1, id: 'd1', token: TOKEN, people: ['one', 'shared'] } };
}

/** The answer to any change but a mark. A test that needs its effect sets `worker.cook` itself. */
function applyChange(worker: InventedWorker, path: string, body: unknown): Answer {
  const action = path.slice(path.indexOf(COOK) + COOK.length + 1);
  worker.asked.push({ action, body });
  if (action === 'spoken') return NOTHING;
  if (action !== 'finish') return { json: worker.cook };
  worker.cook = worker.cook && { ...worker.cook, finished: true };
  return { json: { v: 1, cook: worker.cook } };
}

/** What can be asked about a cook, by the last part of the address. */
const aboutCook = (cook: CookState, curves: ProbeCurve[]): Record<string, object> => ({
  active: { id: COOK },
  ticket: { ticket: 'example' },
  curves: { curves },
  meal: placeOf(cook),
});

/** Deleting the cook, or putting it back. Null for anything else. */
function answerEnding(worker: InventedWorker, method: string, path: string): Answer | null {
  if (method === 'DELETE' && path.endsWith(`/cooks/${COOK}`)) {
    worker.asked.push({ action: 'delete', body: null });
    worker.cook = null;
    return NOTHING;
  }
  if (!path.endsWith('/restore')) return null;
  worker.asked.push({ action: 'restore', body: null });
  return NOTHING;
}

/** Starting a timer is a change like any other. Only a mark is applied here. */
const isMark = (path: string): boolean => path.includes('/steps/') && !path.endsWith('/start');

function answerCook(worker: InventedWorker, { method, path, body, signedIn }: Asked): Answer {
  if (!signedIn) return REFUSED;
  const ended = answerEnding(worker, method, path);
  if (ended) return ended;
  if (path.endsWith('/push/register')) {
    worker.asked.push({ action: 'push/register', body });
    return NOTHING;
  }
  if (!worker.cook) return NOTHING;
  const known = aboutCook(worker.cook, worker.curves)[path.split('/').at(-1) ?? ''];
  if (known) return { json: { v: 1, ...known } };
  if (!isMark(path)) return applyChange(worker, path, body);
  const mark = body?.['mark'] ?? '';
  worker.marks.push({ path, mark });
  worker.cook = applyMark(worker.cook, path, mark);
  return { json: worker.cook };
}

export async function inventWorker(page: Page): Promise<InventedWorker> {
  let live: WebSocketRoute | undefined;
  const worker: InventedWorker = {
    cook: inventCook(),
    online: true,
    marks: [],
    asked: [],
    curves: [],
    tell: () => live?.send(JSON.stringify({ type: 'state', ...worker.cook })),
    drop: async () => live?.close(),
  };
  await page.routeWebSocket(/\/live\?ticket=/, (socket) => {
    live = socket;
    worker.tell();
  });
  await page.route('**/api/v1/**', async (route) => {
    if (!worker.online) return route.abort();
    const request = route.request();
    const asked: Asked = {
      method: request.method(),
      path: new URL(request.url()).pathname,
      body: request.postDataJSON() as Asked['body'],
      signedIn: request.headers()['authorization'] === `Bearer ${TOKEN}`,
    };
    const answer = asked.path.includes('/devices')
      ? answerDevice(asked)
      : answerCook(worker, asked);
    return route.fulfill(answer);
  });
  return worker;
}

export async function signIn(page: Page): Promise<void> {
  await page.getByLabel('Household code').fill(CODE);
  await page.getByLabel('Name for this device').fill('Example screen');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Shared' }).click();
}

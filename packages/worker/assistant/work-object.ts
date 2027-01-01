import { DurableObject } from 'cloudflare:workers';
import { fromThrown } from '../api/respond.ts';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';
import { endWork, type WorkProblem } from '../store/work.ts';
import { configuredModel } from './model.ts';
import { runJob, type AskedJob } from './run.ts';

export interface NewWork {
  id: string;
  by: string;
  asked: AskedJob;
}

type Kept = Pick<NewWork, 'id' | 'by'> & { asked: string; photos: number };

const WORK = 'work';
const TRIES = 'tries';
const WAITS = 'waits';
const ENDED = 'ended';
const WRITE_AGAIN_SECONDS = 60;
const WAIT_MARGIN_SECONDS = 5;
const photoKey = (position: number): string => `photo:${position}`;

const INTERRUPTED: WorkProblem = {
  code: 'unavailable',
  message: 'It was interrupted before it finished. Ask for it again.',
};

type Ended = Parameters<typeof endWork>[2];
/** Waiting helps when somebody else is reading it, and not when a draft has moved on. */
const isHeld = (ended: Ended): boolean =>
  'problem' in ended &&
  ended.problem.code === 'conflict' &&
  !ended.problem.details?.some(({ path }) => path === 'revision');

/** What went wrong, in the words the API would have used had the person waited. */
async function problemOf(thrown: unknown): Promise<WorkProblem> {
  const { error } = await fromThrown(thrown).json<{ error: WorkProblem }>();
  return error;
}

/**
 * One thing asked of the assistant that takes minutes. A request ends when the person leaves the
 * page, and its work may be stopped with it, so the work is done here, from an alarm, which
 * belongs to nobody's request. What was asked is kept until it is done, so that a restart of
 * this object starts the work again and does not lose it.
 */
export class WorkObject extends DurableObject<Env> {
  /** Photos are kept one by one, because one stored value has a size limit. */
  async begin({ id, by, asked }: NewWork): Promise<void> {
    const { kv } = this.ctx.storage;
    const {
      images = [],
      image,
      ...rest
    } = asked as AskedJob & {
      images?: unknown[];
      image?: unknown;
    };
    const photos = image ? [image] : images;
    photos.forEach((photo, position) => kv.put(photoKey(position), photo));
    kv.put<Kept>(WORK, { id, by, asked: JSON.stringify(rest), photos: photos.length });
    await this.ctx.storage.setAlarm(Date.now() + config.work.startAfterSeconds * 1000);
  }

  override async alarm(): Promise<void> {
    const { kv } = this.ctx.storage;
    const kept = kv.get<Kept>(WORK);
    if (!kept) return;
    const ended = kv.get<Ended>(ENDED) ?? (await this.#doOnce(kept));
    if (ended === null) return;
    // Kept before it is written down, so that a failure to write it never does the job again.
    kv.put(ENDED, ended);
    try {
      await endWork(this.env, kept.id, ended);
      await this.ctx.storage.deleteAll();
    } catch (thrown) {
      console.warn('What came of some work could not be written down yet', thrown);
      await this.ctx.storage.setAlarm(Date.now() + WRITE_AGAIN_SECONDS * 1000);
    }
  }

  /** Null when it has to wait and try again. */
  async #doOnce(kept: Kept): Promise<Ended | null> {
    const { kv } = this.ctx.storage;
    const tries = (kv.get<number>(TRIES) ?? 0) + 1;
    kv.put(TRIES, tries);
    const ended = await this.#do(kept, tries);
    return tries > 1 && isHeld(ended) && this.#mayWait() ? null : ended;
  }

  /**
   * A try that was cut short can leave its claim on a recipe being read, and the next try is
   * then told to wait. So it waits until that claim is given up, a few times at most, and the
   * wait is not counted as a try.
   */
  #mayWait(): boolean {
    const { kv } = this.ctx.storage;
    const waits = (kv.get<number>(WAITS) ?? 0) + 1;
    if (waits > config.work.maxWaits) return false;
    kv.put(WAITS, waits);
    kv.put(TRIES, (kv.get<number>(TRIES) ?? 1) - 1);
    const again = Date.now() + (config.reading.giveUpAfterSeconds + WAIT_MARGIN_SECONDS) * 1000;
    void this.ctx.storage.setAlarm(again);
    return true;
  }

  /** An alarm that was cut short runs again. More than a few times, and it is given up. */
  async #do(kept: Kept, tries: number): Promise<Ended> {
    if (tries > config.work.maxTries) return { problem: INTERRUPTED };
    try {
      const model = configuredModel(this.env);
      const reply = await runJob(this.env, model, this.#asked(kept), kept.by);
      return { reply: { ...reply, ...(model.isExample && { example: true }) } };
    } catch (thrown) {
      return { problem: await problemOf(thrown) };
    }
  }

  #asked({ asked, photos }: Kept): AskedJob {
    const { kv } = this.ctx.storage;
    const images = Array.from({ length: photos }, (_, position) => kv.get(photoKey(position)));
    return { ...JSON.parse(asked), ...(photos > 0 && { images }) } as AskedJob;
  }
}

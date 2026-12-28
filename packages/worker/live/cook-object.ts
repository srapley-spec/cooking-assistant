import { DurableObject } from 'cloudflare:workers';
import {
  CONTRACT_VERSION,
  type Actor,
  type CookState,
  type DeviceAlerts,
  type LiveStep,
  type ProbeCurve,
  type ProbeCurves,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import { nudgeHouse } from '../adapters/house.ts';
import live from '../config/live.json';
import type { Env } from '../env.ts';
import { AlertLog } from './alert-log.ts';
import { Announcer, deviceAlerts } from './announcer.ts';
import * as change from './changes.ts';
import { Connections } from './connections.ts';
import { nextLook, speakerQueue } from './dispatch.ts';
import { isKnownSource, probeSource } from './house.ts';
import { outcome, type Outcome } from './outcome.ts';
import { noticeTargets, probeCurves } from './probes.ts';
import { ReadingStore, type Reading } from './readings.ts';
import {
  lastingPart,
  newRecord,
  type CookHistory,
  type CookSeed,
  type LiveRecord,
} from './record.ts';
import { running, type RunningCook } from './running.ts';
import { RequestLimit } from './request-limit.ts';
import { buildState, type Stores } from './state.ts';
import { isAfter, later, now, SECOND } from './time.ts';

const RECORD = 'record';

/**
 * One running cook. Everything that changes it goes through here one at a time, so two devices
 * can never disagree about what happened. It survives restarts: nothing lives only in memory.
 */
export class CookObject extends DurableObject<Env> {
  readonly #stores: Stores;
  readonly #connections: Connections;
  readonly #announcer: Announcer;
  readonly #ingestLimit = new RequestLimit(live.ingest);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const { sql } = ctx.storage;
    this.#stores = { readings: new ReadingStore(sql), log: new AlertLog(sql) };
    this.#connections = new Connections(ctx);
    this.#announcer = new Announcer(env, this.#stores);
  }

  // --- What the API and the assistant call ---

  start(seed: CookSeed): Promise<Outcome<CookState>> {
    return outcome(async () => {
      if (this.#stored()) throw new ApiError('conflict', 'This cook has already started.');
      const record = newRecord(seed, now());
      await this.#save(record);
      if (record.mode === 'home') this.ctx.waitUntil(nudgeHouse(this.env));
      return this.#state(record);
    });
  }

  state(): Promise<Outcome<CookState>> {
    return outcome(() => this.#state(this.#record()));
  }

  mark(request: change.MarkRequest): Promise<Outcome<CookState>> {
    return this.#change((record) => change.markStep(record, request, now()));
  }

  shift(request: { minutes: number; actor: Actor }): Promise<Outcome<CookState>> {
    return this.#change((record) => change.shiftCook(this.#at(record), request, now()));
  }

  addTimer(request: {
    text: string;
    minutes: number;
    actor: Actor;
  }): Promise<Outcome<{ state: CookState; timer: LiveStep }>> {
    return outcome(async () => {
      const { record, timer } = change.addTimer(this.#running(), request, now());
      return { state: await this.#apply(record), timer };
    });
  }

  changeTimer(request: {
    timerId: string;
    minutes: number;
    actor: Actor;
  }): Promise<Outcome<CookState>> {
    return this.#change((record) => change.changeTimer(this.#at(record), request, now()));
  }

  settleChange(id: string, settlement: change.Settlement): Promise<Outcome<CookState>> {
    return this.#change((record) => change.settleChange(this.#at(record), id, settlement, now()));
  }

  setSpeaker(on: boolean): Promise<Outcome<CookState>> {
    return this.#change((record) => ({ ...record, speakerOn: on }));
  }

  /** A temperature somebody read and typed in. */
  typedReading(probe: number, value: number): Promise<Outcome<CookState>> {
    return this.#change((record) => {
      const source = probeSource(probe);
      if (!source) throw new ApiError('invalid', 'There is no probe with that number.');
      return this.#withReadings(record, [{ source, kind: 'core-temperature', value, at: now() }]);
    });
  }

  /** Readings from the house, or an empty list to say it is still there. */
  houseReadings(readings: Reading[]): Promise<Outcome<null>> {
    return outcome(async () => {
      const record = this.#running();
      if (!this.#ingestLimit.allow()) {
        throw new ApiError('rate-limited', 'Send readings less often.');
      }
      const latest = later(now(), live.clockToleranceSeconds * SECOND);
      const usable = readings.filter((item) => isKnownSource(item) && !isAfter(item.at, latest));
      const next = this.#withReadings({ ...record, heardAt: now() }, usable);
      const reached = next.steps.some(
        ({ reachedAt }, index) => reachedAt !== record.steps[index]?.reachedAt,
      );
      await this.#save(next, reached);
      return null;
    });
  }

  curves(): Promise<Outcome<ProbeCurves>> {
    return outcome(() => ({ v: CONTRACT_VERSION, curves: this.#curves(this.#at(this.#record())) }));
  }

  /** What happened, for the lasting record. Can be asked for before or after the end. */
  history(): Promise<Outcome<CookHistory>> {
    return outcome(() => {
      const cook = this.#at(this.#record());
      const announcements = this.#stores.log.all();
      return { ...lastingPart(cook), probes: this.#curves(cook), announcements };
    });
  }

  alerts(): Promise<Outcome<DeviceAlerts>> {
    return outcome(() => deviceAlerts(this.#at(this.#running()), this.#stores, now()));
  }

  deviceSpoke(alertId: string, device: string): Promise<Outcome<null>> {
    return outcome(async () => {
      const record = this.#running();
      this.#stores.log.add(alertId, 'device-spoke', now(), device);
      await this.#save(record);
      return null;
    });
  }

  /** The sentence the kitchen speaker should say now. The same answer until it is said or lapses. */
  nextToSpeak(): Promise<Outcome<{ id: string; text: string } | null>> {
    return outcome(() => {
      const [next] = speakerQueue(this.#at(this.#running()), this.#stores, now());
      return next ? { id: next.id, text: next.text } : null;
    });
  }

  speakerSpoke(announcementId: string, by: string): Promise<Outcome<null>> {
    return outcome(async () => {
      const record = this.#running();
      this.#stores.log.add(announcementId, 'speaker-spoke', now(), by);
      await this.#save(record);
      return null;
    });
  }

  finish(): Promise<Outcome<CookState>> {
    return outcome(async () => {
      const record = this.#record();
      if (record.finishedAt) return this.#state(record);
      const state = await this.#apply({ ...record, finishedAt: now() });
      this.#connections.closeAll();
      if (record.mode === 'home') this.ctx.waitUntil(nudgeHouse(this.env));
      return state;
    });
  }

  issueTicket(deviceId: string): Promise<Outcome<string>> {
    return outcome(() => {
      this.#running();
      return this.#connections.issueTicket(deviceId);
    });
  }

  async signOut(deviceId: string) {
    await this.#connections.closeDevice(deviceId);
  }

  // --- What the platform calls ---

  /** Only the live connection arrives as a request. Its ticket is checked here. */
  override async fetch(request: Request): Promise<Response> {
    const ticket = new URL(request.url).searchParams.get('ticket') ?? '';
    const response = await this.#connections.open(ticket, () => this.#state(this.#record()));
    await this.#schedule(this.#at(this.#record()));
    return response;
  }

  /** Clients send nothing that matters here: every change goes through the API. */
  override webSocketMessage() {
    return;
  }

  override async alarm() {
    const record = this.#stored();
    if (!record || record.finishedAt) return;
    await this.#save(record);
  }

  // --- Inside ---

  #stored(): LiveRecord | undefined {
    return this.ctx.storage.kv.get<LiveRecord>(RECORD);
  }

  #record(): LiveRecord {
    const record = this.#stored();
    if (!record) throw new ApiError('not-found', 'There is no such cook.');
    return record;
  }

  #running(): LiveRecord {
    const record = this.#record();
    if (record.finishedAt) throw new ApiError('conflict', 'This cook has ended.');
    return record;
  }

  /** The cook with its real times. They are worked out when needed and never stored. */
  #at(record: LiveRecord): RunningCook {
    return running(record, this.#stores.readings, now());
  }

  #state(record: LiveRecord, cook = this.#at(record)): CookState {
    return buildState(cook, this.#stores, now());
  }

  #curves(cook: RunningCook): ProbeCurve[] {
    return probeCurves(cook, this.#stores.readings.thinned.bind(this.#stores.readings), now());
  }

  #withReadings(record: LiveRecord, readings: Reading[]): LiveRecord {
    this.#stores.readings.add(readings);
    const curves = this.#stores.readings.curve.bind(this.#stores.readings);
    const noticed = noticeTargets(this.#at(record).steps, record.marks, curves, now());
    const steps = record.steps.map((step, index) => {
      const reachedAt = noticed[index]?.reachedAt;
      return reachedAt ? { ...step, reachedAt } : step;
    });
    return { ...record, steps };
  }

  #change(work: (record: LiveRecord) => LiveRecord): Promise<Outcome<CookState>> {
    return outcome(() => this.#apply(work(this.#running())));
  }

  /** Saves a change someone made, and tells locked phones that their schedule is out of date. */
  #apply(record: LiveRecord): Promise<CookState> {
    return this.#save(record, true);
  }

  /** The one way anything is stored: save, show, set the next look, announce what is due. */
  async #save(record: LiveRecord, scheduleChanged = false): Promise<CookState> {
    this.ctx.storage.kv.put(RECORD, record);
    const cook = this.#at(record);
    const state = this.#state(record, cook);
    this.#connections.send(state);
    await this.#schedule(cook);
    this.ctx.waitUntil(this.#announce(cook, scheduleChanged));
    return state;
  }

  async #announce(cook: RunningCook, scheduleChanged: boolean) {
    const [houseTookIt] = await Promise.all([
      this.#announcer.nudgeIfNeeded(cook, now()),
      this.#announcer.pushDue(cook, now()),
      ...(scheduleChanged ? [this.#announcer.pushRefresh(cook.record.id)] : []),
    ]);
    if (!houseTookIt) await this.#schedule(this.#at(this.#record()), true);
  }

  async #schedule(cook: RunningCook, retry = false) {
    const watching = this.#connections.watching;
    const next = nextLook(cook, this.#stores, { watching, retry, now: now() });
    if (next) await this.ctx.storage.setAlarm(Date.parse(next));
    else await this.ctx.storage.deleteAlarm();
  }
}

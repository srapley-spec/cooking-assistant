import { DurableObject } from 'cloudflare:workers';
import {
  type CookState,
  type DeviceAlerts,
  type LiveStep,
  type OvenRequest,
  type ProbeCurves,
} from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import type { Env } from '../env.ts';
import { tellPlan } from '../meals/prep.ts';
import { endCook, moveCook } from '../store/cooks.ts';
import { AlertLog } from './alert-log.ts';
import { Announcer, deviceAlerts } from './announcer.ts';
import type { ProbeChoice } from './assign-probes.ts';
import * as change from './changes.ts';
import { Connections } from './connections.ts';
import { speakerQueue } from './dispatch.ts';
import { cookHistory, curvesOf } from './history.ts';
import { tellHouse } from './house.ts';
import { Intake } from './intake.ts';
import { Lookout } from './lookout.ts';
import { outcome, type Outcome } from './outcome.ts';
import { startStep, type StartRequest } from './pace.ts';
import * as orders from './oven-orders.ts';
import * as prep from './prep.ts';
import { ReadingStore, type Reading } from './readings.ts';
import { newRecord, type CookHistory, type CookSeed, type LiveRecord } from './record.ts';
import { RecordStore } from './record-store.ts';
import { running, type RunningCook } from './running.ts';
import { buildState, type Stores } from './state.ts';
import { now } from './time.ts';

/**
 * One running cook. Everything that changes it goes through here one at a time, so two devices
 * can never disagree about what happened. It survives restarts: nothing lives only in memory.
 */
export class CookObject extends DurableObject<Env> {
  readonly #records: RecordStore;
  readonly #stores: Stores;
  readonly #connections: Connections;
  readonly #lookout: Lookout;
  readonly #intake: Intake;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const { kv, sql } = ctx.storage;
    this.#records = new RecordStore(kv);
    this.#stores = { readings: new ReadingStore(sql), log: new AlertLog(sql) };
    this.#intake = new Intake(this.#stores.readings);
    this.#connections = new Connections(ctx);
    this.#lookout = new Lookout({
      storage: ctx.storage,
      stores: this.#stores,
      connections: this.#connections,
      announcer: new Announcer(env, this.#stores),
      current: () => this.#at(this.#records.read()),
    });
  }

  // --- What the API and the assistant call ---

  start(seed: CookSeed): Promise<Outcome<CookState>> {
    return outcome(async () => {
      if (this.#records.find()) throw new ApiError('conflict', 'This cook has already started.');
      const record = newRecord(seed, now());
      await this.#save(record);
      tellHouse(this.ctx, this.env, record);
      return this.#state(record);
    });
  }

  state(): Promise<Outcome<CookState>> {
    return outcome(() => this.#state(this.#records.read()));
  }

  mark(request: change.MarkRequest): Promise<Outcome<CookState>> {
    return outcome(() => {
      const { readings } = this.#stores;
      const record = change.markStep(this.#records.running(), request, { now: now(), readings });
      return this.#applyMark(record, request.stepId);
    });
  }

  /** Gives a block of prep its timers. Starting it twice changes nothing. */
  startPrep(request: prep.PrepRequest): Promise<Outcome<CookState>> {
    return this.#change((record) => prep.addPrep(this.#at(record), request, now()));
  }

  /** The meal itself starts while its prep is still going on. */
  joinMeal(seed: CookSeed): Promise<Outcome<CookState>> {
    return outcome(async () => {
      const { id } = prep.requirePrepOnly(this.#records.running());
      await moveCook(this.env, id, seed.mode);
      // Read again, because something may have been marked meanwhile.
      const record = prep.joinMeal(this.#records.running(), seed, now());
      const state = await this.#apply(record);
      tellHouse(this.ctx, this.env, record);
      return state;
    });
  }

  shift(request: change.ScheduleMove): Promise<Outcome<{ state: CookState; moved: string[] }>> {
    return outcome(async () => {
      const cook = this.#at(this.#records.running());
      const record = change.shiftCook(cook, request, now());
      const moved = change.stepsMoved(cook, cook.asIf(record));
      return { state: await this.#apply(record), moved };
    });
  }

  addTimer(request: change.NewTimer): Promise<Outcome<{ state: CookState; timer: LiveStep }>> {
    return outcome(async () => {
      const { record, timer } = change.addTimer(this.#records.running(), request, now());
      return { state: await this.#apply(record), timer };
    });
  }

  /** At the cook's own pace: somebody says that a timer or a roast has begun, or takes that back. */
  startStep(request: StartRequest): Promise<Outcome<CookState>> {
    return this.#change((record) => startStep(record, request, now()));
  }

  changeTimer(request: change.TimerChange): Promise<Outcome<CookState>> {
    return this.#change((record) => change.changeTimer(this.#at(record), request, now()));
  }

  settleChange(id: string, settlement: change.Settlement): Promise<Outcome<CookState>> {
    return outcome(() => {
      const record = this.#records.running();
      const settled = change.settleChange(this.#at(record), id, settlement, now());
      return this.#applyMark(settled, change.findChange(record, id).stepId);
    });
  }

  setSpeaker(on: boolean): Promise<Outcome<CookState>> {
    return this.#change((record) => ({ ...record, speakerOn: on }));
  }

  /** A temperature somebody read and typed in. */
  typedReading(probe: number, value: number): Promise<Outcome<CookState>> {
    return this.#change((record) => this.#intake.typed(record, probe, value));
  }

  /** Says what a probe is in. */
  setProbe(choice: ProbeChoice): Promise<Outcome<CookState>> {
    return this.#change((record) => this.#intake.placed(record, choice));
  }

  /** Readings from the house, or an empty list to say it is still there. */
  houseReadings(readings: Reading[]): Promise<Outcome<null>> {
    return outcome(async () => {
      const { record, isReached } = this.#intake.fromHouse(this.#records.running(), readings);
      await this.#save(record, isReached);
      return null;
    });
  }

  /** What a person asks of an oven. It waits here until the house comes for it. */
  orderOven(oven: string, request: OvenRequest): Promise<Outcome<CookState>> {
    return outcome(() =>
      this.#save(orders.orderOven(this.#records.running(), { oven, request }, now())),
    );
  }

  /** The house says which ovens it can set, and takes the next order if there is one. */
  nextOvenOrder(said: orders.OvenSaid[]): Promise<Outcome<orders.HouseOrder | null>> {
    return outcome(() => {
      const before = this.#records.running();
      const { record, order, isNews } = orders.answerHouse(before, said, now());
      this.#records.put(record);
      if (isNews) this.#connections.send(this.#state(record));
      return order;
    });
  }

  ovenAnswered(id: string, result: orders.OrderResult): Promise<Outcome<CookState>> {
    return outcome(() => this.#save(orders.settleOrder(this.#records.running(), id, result)));
  }

  curves(): Promise<Outcome<ProbeCurves>> {
    return outcome(() => curvesOf(this.#at(this.#records.read()), this.#stores, now()));
  }

  /** What happened, for the lasting record. Can be asked for before or after the end. */
  history(): Promise<Outcome<CookHistory>> {
    return outcome(() => cookHistory(this.#at(this.#records.read()), this.#stores, now()));
  }

  alerts(): Promise<Outcome<DeviceAlerts>> {
    return outcome(() => deviceAlerts(this.#at(this.#records.running()), this.#stores, now()));
  }

  deviceSpoke(alertId: string, device: string): Promise<Outcome<null>> {
    return this.#spoken(alertId, 'device-spoke', device);
  }

  /** The sentence the kitchen speaker should say now. The same answer until it is said or lapses. */
  nextToSpeak(): Promise<Outcome<{ id: string; text: string } | null>> {
    return outcome(() => {
      const [next] = speakerQueue(this.#at(this.#records.running()), this.#stores, now());
      return next ? { id: next.id, text: next.text } : null;
    });
  }

  speakerSpoke(announcementId: string, by: string): Promise<Outcome<null>> {
    return this.#spoken(announcementId, 'speaker-spoke', by);
  }

  finish(): Promise<Outcome<CookState>> {
    return outcome(() => this.#end());
  }

  issueTicket(deviceId: string): Promise<Outcome<string>> {
    return outcome(() => {
      this.#records.running();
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
    const response = await this.#connections.open(ticket, () => this.#state(this.#records.read()));
    await this.#lookout.schedule(this.#at(this.#records.read()));
    return response;
  }

  /** Clients send nothing that matters here: every change goes through the API. */
  override webSocketMessage() {
    return;
  }

  override async alarm() {
    const record = this.#records.find();
    if (record && !record.finishedAt) await this.#save(record);
  }

  // --- Inside ---

  #spoken(id: string, event: 'device-spoke' | 'speaker-spoke', by: string): Promise<Outcome<null>> {
    return outcome(async () => {
      const record = this.#records.running();
      this.#stores.log.add(id, event, now(), by);
      await this.#save(record);
      return null;
    });
  }

  /** The cook with its real times. They are worked out when needed and never stored. */
  #at(record: LiveRecord): RunningCook {
    return running(record, this.#stores.readings, now());
  }

  #state(record: LiveRecord, cook = this.#at(record)): CookState {
    return buildState(cook, this.#stores, now());
  }

  /** Saves what may have changed a mark. The plan hears of it, and prep that is all done ends. */
  async #applyMark(record: LiveRecord, stepId: string | null): Promise<CookState> {
    const state = await this.#apply(record);
    if (stepId !== null) await tellPlan(this.env, record, stepId);
    return prep.isPrepOver(this.#records.read()) ? this.#end() : state;
  }

  /** Ends the cook. The list of cooks goes first, so if that fails the cook can be ended again. */
  async #end(): Promise<CookState> {
    await this.#records.closedWhile(() => endCook(this.env, this.#records.read()));
    const record = this.#records.read();
    if (record.finishedAt) return this.#state(record);
    const state = await this.#apply({ ...record, finishedAt: now() });
    this.#connections.closeAll();
    tellHouse(this.ctx, this.env, record);
    return state;
  }

  #change(work: (record: LiveRecord) => LiveRecord): Promise<Outcome<CookState>> {
    return outcome(() => this.#apply(work(this.#records.running())));
  }

  /** Saves a change someone made, and tells locked phones that their schedule is out of date. */
  #apply = (record: LiveRecord): Promise<CookState> => this.#save(record, true);

  /** The one way anything is stored: save, show, set the next look, announce what is due. */
  async #save(record: LiveRecord, scheduleChanged = false): Promise<CookState> {
    this.#records.put(record);
    const cook = this.#at(record);
    const state = this.#state(record, cook);
    this.#connections.send(state);
    await this.#lookout.schedule(cook);
    this.ctx.waitUntil(this.#lookout.announce(cook, scheduleChanged));
    return state;
  }
}

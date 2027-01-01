/**
 * Asks the real assistant for a recipe for each kind of meal and judges what it wrote:
 * `node tools/real-assistant/run.ts`, from the real-assistant workflow only. It spends money, so
 * before anything else it adds up the month and refuses to start if this run, at its ceiling,
 * could take the month past the cap (tests/real-assistant/budget.json). While it runs, every call
 * asks this program's meter first. Stopped by the cap is never a pass.
 */
import { spawn } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { ROOT } from '../lib/config.ts';
import { mayStart, meter, whyNotThisRun, type Budget, type Prices, type Usage } from './budget.ts';
import { earlierCosts, gitHubLedger, monthStart } from './ledger.ts';

const read = <T>(path: string): T => JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T;
const STOPPED = 2;
const OK = 200;
const PAYMENT_REQUIRED = 402;
const DECIMALS = 4;
const dollars = (amount: number, decimals = 2) => `$${amount.toFixed(decimals)}`;

type Settings = Budget & { workflow: string; costArtifact: string };
type Meter = ReturnType<typeof meter>;

function tell(line: string): void {
  console.log(line);
  const { GITHUB_STEP_SUMMARY: summary } = process.env;
  if (summary) appendFileSync(summary, `${line}\n\n`);
}

/** The workflow names the record of what this run cost after this. */
function record(cost: number): void {
  const { GITHUB_OUTPUT: output } = process.env;
  if (output) appendFileSync(output, `cost=${cost.toFixed(DECIMALS)}\n`);
}

async function monthSoFar(settings: Settings) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: run } = process.env;
  if (!token || !repository || !run) {
    throw new Error('Without GitHub there is no record of the month, so nothing may be spent.');
  }
  const ledger = gitHubLedger(repository, token);
  const runs = await ledger.runsSince(settings.workflow, monthStart(new Date()));
  return earlierCosts(runs, Number(run), ledger.artifactNamesOf, settings.costArtifact);
}

type Said = { id: string; inputCharacters: number; maxOutputTokens: number } & Usage;

async function bodyOf(request: IncomingMessage): Promise<Said> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Said;
}

function answer(run: Meter, path: string | undefined, said: Said): number {
  if (path === '/may') return run.may(said.id, said) ? OK : PAYMENT_REQUIRED;
  run.used(said.id, said);
  return OK;
}

/** The meter as a local address, which the model inside the runtime of the Worker asks. */
async function serve(run: Meter) {
  const server = createServer((request, response) => {
    void bodyOf(request).then((said) => response.writeHead(answer(run, request.url, said)).end());
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
}

const ask = (meterUrl: string): Promise<number> =>
  new Promise((resolve) => {
    const env = { ...process.env, REAL_ASSISTANT_METER: meterUrl };
    const child = spawn('npx', ['vitest', 'run', '--config', 'vitest.real.config.ts'], {
      ...{ cwd: ROOT, env, stdio: 'inherit' },
    });
    child.on('exit', (code) => {
      resolve(code ?? 1);
    });
  });

async function spend(settings: Settings, spent: number): Promise<number> {
  const { pricePerMillionTokens: prices } = read<{ pricePerMillionTokens: Prices }>(
    'packages/worker/config/assistant.json',
  );
  const run = meter(settings.runCeilingUSD, prices);
  const served = await serve(run);
  const code = await ask(served.url);
  served.close();
  record(run.spent());
  const month = `${dollars(spent + run.spent())} of $${settings.monthlyCapUSD} a month`;
  tell(`This run: ${dollars(run.spent(), DECIMALS)}. The month with it: ${month}.`);
  if (run.refused === 0) return code;
  tell(
    `STOPPED BY THE CAP, which is not a pass: ${run.refused} calls were refused at the ceiling of $${settings.runCeilingUSD} for one run.`,
  );
  return STOPPED;
}

async function main(): Promise<number> {
  const again = whyNotThisRun(process.env.GITHUB_RUN_ATTEMPT);
  if (again) {
    tell(`STOPPED, which is not a pass. ${again}`);
    return STOPPED;
  }
  const settings = read<Settings>('tests/real-assistant/budget.json');
  const { allowed, spent } = mayStart(await monthSoFar(settings), settings);
  if (!allowed) {
    record(0);
    tell(
      `STOPPED BY THE CAP, which is not a pass. Nothing was asked. The month so far: ${dollars(spent)} of $${settings.monthlyCapUSD}, and one run may take $${settings.runCeilingUSD}.`,
    );
    return STOPPED;
  }
  if (!process.env.REAL_ASSISTANT_KEY) throw new Error('There is no key to ask with.');
  return spend(settings, spent);
}

if (import.meta.main) process.exitCode = await main();

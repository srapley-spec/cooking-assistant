/** What the model has cost this month, and the cap on it. Amounts are millionths of the currency. */
import type { AssistantJob, AssistantReply } from '@cooking-assistant/core';
import { ApiError } from '../api/api-error.ts';
import config from '../config/assistant.json';
import type { Env } from '../env.ts';

const MICROS = 1_000_000;
const CAP = Math.round(config.monthlyCap * MICROS);

export interface Tokens {
  inputTokens: number;
  outputTokens: number;
}

/** Tokens times a price per million tokens is already in millionths. */
export const costOf = ({ inputTokens, outputTokens }: Tokens): number =>
  Math.ceil(
    inputTokens * config.pricePerMillionTokens.input +
      outputTokens * config.pricePerMillionTokens.output,
  );

const monthOf = (now: number) => new Date(now).toISOString().slice(0, 7);

/**
 * Enters the most a request could cost before it is sent, unless that would pass the cap. One
 * statement, so requests sent together cannot each find room for themselves alone.
 */
export async function reserve(
  env: Env,
  job: AssistantJob,
  most: Tokens,
  { cap = CAP, cost = costOf(most), now = Date.now() } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  const month = monthOf(now);
  const { meta } = await env.DB.prepare(
    `INSERT INTO model_usage
       (id, month, job, model, input_tokens, output_tokens, cost_micros, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8
     WHERE (SELECT COALESCE(SUM(cost_micros), 0) FROM model_usage WHERE month = ?2) + ?7 <= ?9`,
  )
    .bind(id, month, job, config.model, most.inputTokens, most.outputTokens, cost, now, cap)
    .run();
  if (meta.changes === 0) {
    throw new ApiError(
      'cap-reached',
      'This month’s spending limit for the assistant is used up.',
    );
  }
  return id;
}

/** Replaces the most it could have cost with what it did. If it never answered, the most stands. */
export async function settle(env: Env, id: string, used: Tokens): Promise<void> {
  await env.DB.prepare(
    'UPDATE model_usage SET input_tokens = ?, output_tokens = ?, cost_micros = ? WHERE id = ?',
  )
    .bind(used.inputTokens, used.outputTokens, costOf(used), id)
    .run();
}

export async function monthSoFar(env: Env, now = Date.now()): Promise<AssistantReply['usage']> {
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(cost_micros), 0) AS spent FROM model_usage WHERE month = ?',
  )
    .bind(monthOf(now))
    .first<{ spent: number }>();
  return {
    spent: (row?.spent ?? 0) / MICROS,
    cap: config.monthlyCap,
    currency: config.currency,
  };
}

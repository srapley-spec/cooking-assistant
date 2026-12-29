/** The shopping list in words, under the dish each thing is for. */
import type { Plan, PlannedShoppingLine, RecipeMap } from '@cooking-assistant/core';
import { count } from '../format/words.ts';

export interface ShopRow {
  id: string;
  text: string;
  detail: string | undefined;
  /** Ticked: still to buy. */
  toBuy: boolean;
  /** No recipe says how much. */
  noAmount: boolean;
}

export interface ShopGroup {
  label: string;
  rows: ShopRow[];
}

export interface ShopView {
  summary: string;
  groups: ShopGroup[];
  /** What to send to the reminders list, one each. */
  toBuy: string[];
  total: number;
}

const SHARED = 'For more than one dish';

function toRow({
  id,
  text,
  pack,
  optional,
  have,
  amounts,
  quantity,
}: PlannedShoppingLine): ShopRow {
  const detail = [pack && `Sold as: ${pack}`, optional && 'Optional'].filter(Boolean).join(' · ');
  return {
    id,
    text,
    detail: detail || undefined,
    toBuy: !have,
    noAmount: quantity === undefined && amounts.length === 0,
  };
}

/** What several dishes share comes first, because it is on nobody's own list. */
export function toShopView(
  lines: readonly PlannedShoppingLine[],
  plan: Plan,
  recipes: RecipeMap,
): ShopView {
  const groups = new Map<string, ShopRow[]>([[SHARED, []]]);
  for (const line of lines) {
    const [dish = '', another] = line.dishIds;
    const label = another === undefined ? (recipes[dish]?.name ?? dish) : SHARED;
    groups.set(label, [...(groups.get(label) ?? []), toRow(line)]);
  }
  const changes = plan.adaptations?.length ?? 0;
  const people = `For ${count(plan.headCount, 'person', 'people')}`;
  return {
    summary: changes === 0 ? `${people}.` : `${people}, with ${count(changes, 'change')} made.`,
    groups: [...groups]
      .map(([label, rows]) => ({ label, rows }))
      .filter(({ rows }) => rows.length > 0),
    toBuy: lines.filter(({ have }) => !have).map(({ text }) => text),
    total: lines.length,
  };
}

/** A chat belongs to another company, so it is told nobody's name (D781). */
import { NOBODY, pseudonyms, type Pseudonyms } from '../assistant/pseudonyms.ts';
import type { Env } from '../env.ts';
import { getHousehold } from '../store/household.ts';

export async function namesToHide(env: Env): Promise<Pseudonyms> {
  const { household } = await getHousehold(env);
  return pseudonyms(household ?? NOBODY);
}

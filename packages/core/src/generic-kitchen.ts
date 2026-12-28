import kitchen from './data/generic-kitchen.json' with { type: 'json' };
import type { Kitchen } from './types.ts';

/** The kitchen a plan uses when cooking away from home. */
export default kitchen as Kitchen;

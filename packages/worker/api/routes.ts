import { connectorRoutes } from './connectors.ts';
import { assistantRoutes } from './assistant.ts';
import { cookChangeRoutes } from './cook-changes.ts';
import { cookRoutes } from './cooks.ts';
import { cupboardRoutes } from './cupboard.ts';
import { dataRoutes } from './data.ts';
import { deviceRoutes } from './devices.ts';
import { houseRoutes } from './house.ts';
import { freezerRoutes } from './freezer.ts';
import { householdRoutes } from './household.ts';
import { planRoutes } from './plans.ts';
import { memoryRoutes } from './memories.ts';
import { shoppingRoutes } from './shopping.ts';
import { inviteRoutes } from './invites.ts';
import { passkeyRoutes } from './passkeys.ts';
import type { Route } from './route.ts';

/** Every endpoint there is. The access tests are generated from this list. */
export const ROUTES: Route[] = [
  ...deviceRoutes,
  ...passkeyRoutes,
  ...inviteRoutes,
  ...connectorRoutes,
  ...cookRoutes,
  ...cookChangeRoutes,
  ...houseRoutes,
  ...householdRoutes,
  ...freezerRoutes,
  ...cupboardRoutes,
  ...planRoutes,
  ...shoppingRoutes,
  ...dataRoutes,
  ...assistantRoutes,
  ...memoryRoutes,
];

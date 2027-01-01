import type { CookPage } from '../../cook/use-cook-page.ts';
import './cook.css';
import { KitchenDisplay } from './kitchen-display.tsx';
import { NoCook } from './no-cook.tsx';
import { OwnPace } from './own-pace.tsx';
import { PhoneCook } from './phone-cook.tsx';

/** The live cook. The same things can be done at any width; only where they sit changes. */
export function Cook({ page, wide }: { page: CookPage; wide: boolean }) {
  const { view } = page;
  if (!view) return <NoCook page={page} />;
  // One dish has nothing to be kept in step with, so it is one list at any width.
  if (view.own) return <OwnPace view={view} own={view.own} page={page} />;
  const Layout = wide ? KitchenDisplay : PhoneCook;
  return <Layout view={view} page={page} />;
}

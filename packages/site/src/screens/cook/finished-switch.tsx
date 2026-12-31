import { Switch } from '../../components/switch.tsx';
import type { CookPage } from '../../cook/use-cook-page.ts';

/** Above the steps at every width: whether what is finished stays among them or is folded away. */
export function FinishedSwitch({ page }: { page: CookPage }) {
  return (
    <Switch
      label="Keep finished steps in the list"
      on={page.finishedInPlace}
      onChange={page.keepFinishedInPlace}
    />
  );
}

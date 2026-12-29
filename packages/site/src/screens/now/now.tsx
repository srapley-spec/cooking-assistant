import { Button } from '../../components/button.tsx';
import { Card } from '../../components/card.tsx';
import { Notice } from '../../components/notice.tsx';
import { KitchenPage } from '../../components/page.tsx';
import { ProbeTiles } from '../../components/probe-tile.tsx';
import { StepCard } from '../../components/step-card.tsx';
import type { NowView } from '../../cook/now-view.ts';
import type { NowPage } from '../../cook/use-now-page.ts';
import { ROUTES } from '../../routes.ts';
import './now.css';

const WHOLE_COOK = { href: ROUTES.cook, text: 'The whole cook' };

type Steps = Extract<NowView, { kind: 'steps' }>;

function CurrentStep({ view, page }: { view: Steps; page: NowPage }) {
  const { current } = view;
  if (!current) {
    return (
      <Card>
        <p class="now__quiet">{view.quiet}</p>
      </Card>
    );
  }
  return (
    <StepCard {...current} heading="Current step" now>
      <Button kind="primary" cook onPress={() => page.done(current)}>
        Done
      </Button>
    </StepCard>
  );
}

function Aside({ view, page }: { view: Steps; page: NowPage }) {
  return (
    <div class="now__aside">
      {view.next && <StepCard {...view.next} heading="Next step" />}
      <ProbeTiles probes={view.probes} />
      {page.lastDone && (
        <Button cook onPress={page.undo}>
          {`Undo done: ${page.lastDone.text}`}
        </Button>
      )}
    </div>
  );
}

/** The current step and the next one, for the HomeView and any screen left on in the kitchen. */
export function Now({ page }: { page: NowPage }) {
  const { view } = page;
  if (view.kind === 'message') {
    return (
      <KitchenPage title="Cook" onward={WHOLE_COOK}>
        <p class="now__quiet">{view.text}</p>
      </KitchenPage>
    );
  }
  return (
    <KitchenPage title={`${view.clock} · ${view.serving}`} onward={WHOLE_COOK}>
      <Notice>{page.problem ?? view.notice}</Notice>
      <div class="now">
        <CurrentStep view={view} page={page} />
        <Aside view={view} page={page} />
      </div>
    </KitchenPage>
  );
}

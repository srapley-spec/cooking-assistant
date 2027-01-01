import { Card } from '../../components/card.tsx';
import { OvenLines } from '../../components/oven-line.tsx';
import { ProbeTiles } from '../../components/probe-tile.tsx';
import { ReadingForm } from '../../components/reading-form.tsx';
import { TemperaturePlot } from '../../components/temperature-plot.tsx';
import { Label, SectionTitle } from '../../components/text.tsx';
import type { CookView } from '../../cook/cook-view.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { ProbePlaces } from './probe-places.tsx';
import { SetOven } from './set-oven.tsx';

interface Props {
  view: CookView;
  page: CookPage;
}

function ByHand({ view, page }: Props) {
  if (view.byHand.length === 0) return null;
  return (
    <Card>
      <Label>Temperatures</Label>
      {view.byHand.map(({ number, label }) => (
        <ReadingForm
          key={number}
          label={`${label}, °C`}
          disabled={page.saving}
          onReading={(value) => page.read(number, value)}
        />
      ))}
    </Card>
  );
}

/** Each oven, with how to set it where the house can be told. */
function Ovens({ view, page }: Props) {
  return (
    <OvenLines
      ovens={view.ovens}
      under={(oven) => {
        const control = view.ovenControls[oven];
        return control && <SetOven oven={oven} view={control} page={page} />;
      }}
    />
  );
}

/** The ovens alone, for a cook in which nothing else is measured. */
export function OvensOnly({ view, page }: Props) {
  if (view.ovens.length === 0) return null;
  return (
    <>
      <SectionTitle>Ovens</SectionTitle>
      <Ovens view={view} page={page} />
    </>
  );
}

/** Everything measured: probes, their plot, and the ovens. */
export function LiveData({ view, page }: Props) {
  if (!view.measured) return null;
  return (
    <>
      <SectionTitle>Temperatures and ovens</SectionTitle>
      <TemperaturePlot view={view.plot} />
      <ProbeTiles probes={view.probes} />
      <ProbePlaces view={view} page={page} />
      <ByHand view={view} page={page} />
      <Ovens view={view} page={page} />
    </>
  );
}

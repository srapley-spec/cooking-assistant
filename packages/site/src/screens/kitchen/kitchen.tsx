import { AddForm } from '../../components/add-form.tsx';
import { Card } from '../../components/card.tsx';
import { ManyChoices } from '../../components/choices.tsx';
import { ListOrDetail } from '../../components/list-or-detail.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { OpenRows } from '../../components/open-rows.tsx';
import { Page } from '../../components/page.tsx';
import { Stepper } from '../../components/stepper.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import limits from '../../config/equipment-limits.json';
import { setProbes } from '../../kitchen/edit-kitchen.ts';
import type { KitchenView } from '../../kitchen/kitchen-view.ts';
import type { KitchenPageState } from '../../kitchen/use-kitchen-page.ts';
import { ROUTES } from '../../routes.ts';
import { EquipmentDetails } from './equipment-details.tsx';

interface ReadyProps {
  view: KitchenView;
  page: KitchenPageState;
}

function Missing({ view, page }: ReadyProps) {
  if (view.missing.length === 0) return null;
  return (
    <Card tone="planned" label="Recipes also ask for">
      <SectionTitle>Recipes also ask for</SectionTitle>
      <Caption>
        Nothing on your list answers to these, so a plan that needs one will say so. Tap one you
        have.
      </Caption>
      <ManyChoices
        label="Add to the list"
        options={view.missing}
        selected={[]}
        onToggle={page.addMissing}
      />
    </Card>
  );
}

function Lists({ view, page }: ReadyProps) {
  return (
    <>
      <OpenRows
        title="Equipment"
        rows={view.rows}
        empty="Nothing listed yet. Plans use an ordinary kitchen until you add something."
        current={view.open?.id}
        onOpen={page.open}
      />
      <AddForm
        label="Something else you cook with"
        button="Add equipment"
        disabled={page.saving}
        onAdd={page.add}
      />
      <Missing view={view} page={page} />
      <Card label="Temperature probes">
        <Stepper
          label="Temperature probes"
          unit="probe"
          value={view.probes}
          min={0}
          max={limits.mostProbes}
          onChange={(probes) => void page.save((kitchen) => setProbes(kitchen, probes))}
        />
        <Caption>With too few, a plan warns about steps that wait for a temperature.</Caption>
      </Card>
    </>
  );
}

/** What the kitchen has, so that a plan uses the right things and does not overfill them. */
export function KitchenScreen({ page }: { page: KitchenPageState }) {
  return (
    <Page title="Kitchen" current="kitchen" wide>
      <Card tone="sunken">
        <Caption>
          New recipes and plans are written for what is listed here. What you change is kept with
          your household.
        </Caption>
      </Card>
      <Notice>{page.problem}</Notice>
      <LoadedView state={page.state}>
        {(view) => (
          <ListOrDetail
            back={{ href: ROUTES.kitchen, label: 'All equipment' }}
            prompt="Pick something to see how a plan uses it."
            list={<Lists view={view} page={page} />}
            detail={
              view.open && <EquipmentDetails key={view.open.id} open={view.open} page={page} />
            }
          />
        )}
      </LoadedView>
    </Page>
  );
}

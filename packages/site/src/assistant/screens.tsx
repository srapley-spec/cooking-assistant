/** The screens where the assistant helps, each joined to what it needs. */
import type { AssistantJobs } from '@cooking-assistant/core';
import { useAddPage } from '../add/use-add-page.ts';
import { useAdjustPage } from '../adjust/use-adjust-page.ts';
import { useAskPage } from '../ask/use-ask-page.ts';
import { useChangePage } from '../change/use-change-page.ts';
import { useDebriefPage } from '../debrief/use-debrief-page.ts';
import { useDraftPage } from '../draft/use-draft-page.ts';
import { useDraftsPage } from '../draft/use-drafts-page.ts';
import { useNewRecipePage } from '../new-recipe/use-new-recipe-page.ts';
import { stageAhead } from '../meal/stage-ahead.tsx';
import { useQuery } from '../query.ts';
import { Add } from '../screens/add/add.tsx';
import { Adjust } from '../screens/adjust/adjust.tsx';
import { Ask } from '../screens/ask/ask.tsx';
import { Change } from '../screens/change/change.tsx';
import { DebriefScreen } from '../screens/debrief/debrief.tsx';
import { DraftScreen } from '../screens/drafts/draft.tsx';
import { Drafts } from '../screens/drafts/drafts.tsx';
import { NewRecipe } from '../screens/new-recipe/new-recipe.tsx';
import { fromAddress } from '../session/address.tsx';
import { signedIn } from '../session/signed-in.tsx';

type About = AssistantJobs['ask-step'];

const OneDraft = ({ id }: { id: string }) => <DraftScreen page={useDraftPage(id)} />;
const AllDrafts = () => <Drafts page={useDraftsPage()} />;

/** With an id it is one draft; without, everything that is waiting. */
function DraftsScreen({ of: { id } }: { of: { id: string | undefined } }) {
  return id === undefined ? <AllDrafts /> : <OneDraft id={id} />;
}

function aboutStep(valueOf: (name: string) => string | undefined): About | undefined {
  const [step, plan, cook] = ['step', 'plan', 'cook'].map(valueOf);
  if (step === undefined) return undefined;
  if (cook !== undefined) return { step, cook };
  return plan === undefined ? undefined : { step, plan };
}

export const AddScreen = signedIn(() => <Add page={useAddPage()} />);
export const NewRecipeScreen = signedIn(() => (
  <NewRecipe page={useNewRecipePage(useQuery('freezer'))} />
));
export const DraftsRoute = signedIn(
  fromAddress((valueOf) => ({ id: valueOf('id') }), DraftsScreen),
);
export const AdjustScreen = signedIn(
  fromAddress(
    (valueOf) => valueOf('plan'),
    ({ of }) => <Adjust page={useAdjustPage(of)} />,
    stageAhead('adjust'),
  ),
);
export const AskScreen = signedIn(
  fromAddress(aboutStep, ({ of }) => <Ask page={useAskPage(of)} />),
);
export const ChangeScreen = signedIn(
  fromAddress(
    (valueOf) => valueOf('recipe'),
    ({ of }) => <Change page={useChangePage(of)} />,
  ),
);
export const DebriefRoute = signedIn(
  fromAddress(
    (valueOf) => valueOf('id'),
    ({ of }) => <DebriefScreen page={useDebriefPage(of)} />,
    stageAhead('after'),
  ),
);

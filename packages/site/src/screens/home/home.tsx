import { ActionCard, type ActionCardProps } from '../../components/action-card.tsx';
import { AddRecipeLink } from '../../components/add-recipe-link.tsx';
import { AvatarLink } from '../../components/avatar.tsx';
import { ChipLinks } from '../../components/choices.tsx';
import { Field } from '../../components/field.tsx';
import { Form } from '../../components/form.tsx';
import { CardGrid } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { MakeMenuLink } from '../../components/make-menu-link.tsx';
import { Notice } from '../../components/notice.tsx';
import { Page } from '../../components/page.tsx';
import { RowsCard } from '../../components/rows-card.tsx';
import type { LinkRowProps } from '../../components/rows.tsx';
import { Shelf } from '../../components/shelf.tsx';
import { SectionTitle } from '../../components/text.tsx';
import { UndoStrip } from '../../components/undo-strip.tsx';
import type { HomeView, PrivateHome } from '../../home/home-view.ts';
import type { HomePage } from '../../home/use-home-page.ts';
import { recipesPath } from '../../library/filters.ts';
import { ROUTES } from '../../routes.ts';

const SIGN_IN: ActionCardProps = {
  label: 'Not signed in',
  title: 'Sign in to use everything',
  detail: 'Anyone can read the recipes. Saving, planning and cooking need you to sign in once.',
  action: { text: 'Sign in', href: ROUTES.signIn },
  now: true,
};

/** What is in progress, what is waiting for someone, and what is planned. */
function Household({ home }: { home: PrivateHome }) {
  return (
    <>
      <Notice>{home.notice}</Notice>
      <CardGrid>
        {home.carryOn && <ActionCard {...home.carryOn} />}
        {home.planned.map((plan) => (
          <ActionCard key={plan.action.href} {...plan} />
        ))}
        <RowsCard title="Waiting for you" rows={home.waiting} />
      </CardGrid>
    </>
  );
}

/** Left out until it has been fetched. */
const meIn = (view: HomePage['view']) =>
  view.kind === 'ready' ? view.value.private?.me : undefined;

/** Who is signed in, and the way to what is theirs. Before that, the way to sign in. */
function Corner({ page: { signedIn, view } }: { page: HomePage }) {
  if (!signedIn) return <AvatarLink href={ROUTES.signIn} label="Sign in" me={null} />;
  const me = meIn(view);
  return <AvatarLink href={ROUTES.devices} label={me ? me.signedInAs : 'Signed in'} me={me} />;
}

function Browse({ view }: { view: HomeView }) {
  return (
    <section class="shelf">
      <SectionTitle>Browse</SectionTitle>
      <ChipLinks label="Type of meal" links={view.meals} />
      <ChipLinks label="Time of year" links={view.seasons} />
      <a class="text-link" href={ROUTES.recipes}>{`All recipes: ${view.counts}`}</a>
      <a class="text-link" href={recipesPath({ view: 'menus' })}>
        All menus
      </a>
      <MakeMenuLink />
    </section>
  );
}

function Shelves({ view }: { view: HomeView }) {
  return (
    <>
      <Shelf
        title="Ideas for this time of year"
        tiles={view.ideas}
        empty="Nothing is marked for this time of year yet."
        seeAll={ROUTES.recipes}
      />
      {view.private && (
        <Shelf
          title="Favourites"
          tiles={view.private.favourites}
          empty="None yet. Anything one of you gives a heart to appears here."
        />
      )}
      <Shelf title="Cooked recently" tiles={view.recent} empty="Nothing cooked with the app yet." />
    </>
  );
}

const SET_UP: LinkRowProps[] = [
  {
    href: ROUTES.kitchen,
    title: 'Kitchen',
    detail: 'The equipment the planner and the assistant know about',
  },
  {
    href: ROUTES.people,
    title: 'People',
    detail: 'Who comes to eat, how they like things, and what they cannot have',
  },
];

export function Home({ page }: { page: HomePage }) {
  return (
    <Page
      title="What are we cooking?"
      label={page.today}
      current="home"
      corner={<Corner page={page} />}
      wide
    >
      <Form onSubmit={page.search}>
        <Field
          label="Search recipes"
          hideLabel
          search
          placeholder="Search recipes or ingredients"
          value={page.text}
          onInput={page.setText}
        />
      </Form>
      {/* Only on arriving from a delete, so that nothing else on Home is announced as a status. */}
      {page.undo && (
        <>
          <UndoStrip undo={page.undo} disabled={page.saving} />
          <Notice>{page.problem}</Notice>
        </>
      )}
      <AddRecipeLink />
      <LoadedView state={page.view}>
        {(view) => (
          <>
            {view.private ? <Household home={view.private} /> : <ActionCard {...SIGN_IN} />}
            <Shelves view={view} />
            <Browse view={view} />
          </>
        )}
      </LoadedView>
      <RowsCard title="Set up" rows={SET_UP} />
    </Page>
  );
}

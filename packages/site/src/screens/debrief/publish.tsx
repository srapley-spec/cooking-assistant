import { Card } from '../../components/card.tsx';
import { ExactRecord } from '../../components/exact-record.tsx';
import { Section } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { SureButton } from '../../components/sure-button.tsx';
import { Switch } from '../../components/switch.tsx';
import { SectionTitle } from '../../components/text.tsx';
import type { DebriefKnown } from '../../debrief/use-debrief-page.ts';
import { usePublish, type Publish as PublishPage } from '../../debrief/use-publish.ts';

function WhatIsPublic({ page }: { page: PublishPage }) {
  return (
    <Card>
      <p>
        Times, temperatures and how many people ate are always published. Names of guests never are.
        The rest is private unless you switch it on.
      </p>
      <Switch label="What people said" on={page.feedback} onChange={page.setFeedback} />
      <Switch label="Notes from the cook" on={page.notes} onChange={page.setNotes} />
      {page.photos.map(({ id, of }) => (
        <Switch
          key={id}
          label={`Photo: ${of}`}
          on={page.hasPhoto(id)}
          onChange={(on) => page.setPhoto(id, on)}
        />
      ))}
      <LoadedView state={page.record}>
        {(record) => (
          <ExactRecord title="Exactly what will be public" record={record} open={page.hasWords} />
        )}
      </LoadedView>
    </Card>
  );
}

interface PublishProps {
  known: DebriefKnown;
  saves: number;
  onPublished: () => void;
}

function NotPublished(props: PublishProps) {
  const page = usePublish(props);
  return (
    <>
      <WhatIsPublic page={page} />
      <Notice>{page.problem}</Notice>
      <SureButton
        key={page.asks}
        warning="Once published, a record stays in the public history even if it is removed."
        yes="Publish it"
        no="Keep it private"
        onSure={page.publish}
        disabled={!page.canPublish}
      >
        Publish this cook
      </SureButton>
    </>
  );
}

const ALREADY: Record<Exclude<DebriefKnown['publishing'], 'ready'>, string> = {
  'not-ended': 'This cook has not ended yet. It can be published once it has.',
  published: 'This cook has been published.',
};

/** A cook becomes public only here, after a person has seen what that means. */
export function Publish(props: PublishProps) {
  const { publishing } = props.known;
  return (
    <Section>
      <SectionTitle>Make it public</SectionTitle>
      {publishing === 'ready' ? <NotPublished {...props} /> : <p>{ALREADY[publishing]}</p>}
    </Section>
  );
}

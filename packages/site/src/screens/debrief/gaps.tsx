import { AddLine } from '../../components/add-line.tsx';
import { Card } from '../../components/card.tsx';
import { Section } from '../../components/layout.tsx';
import { Notice } from '../../components/notice.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { Caption, Label, Note, SectionTitle } from '../../components/text.tsx';
import type { GapView } from '../../debrief/debrief-view.ts';
import { useGaps, type Gaps as GapsPage } from '../../debrief/use-gaps.ts';

function Gap({ gap, page, ready }: { gap: GapView; page: GapsPage; ready: boolean }) {
  const saved = page.savedFor(gap);
  return (
    <Card>
      {gap.about && <Label>{gap.about}</Label>}
      <p>{gap.text}</p>
      {saved === undefined ? (
        <AddLine
          label="What you remember"
          action="Save"
          onAdd={(text) => page.answer(gap, text)}
          disabled={page.saving || !ready}
        />
      ) : (
        <>
          <Note>{saved}</Note>
          <div>
            <StatusFlag tone="done" text="Saved as a note" />
          </div>
        </>
      )}
    </Card>
  );
}

interface GapsProps {
  cook: string;
  gaps: GapView[];
  /** Who is answering. Until somebody says, nothing can be saved. */
  by: string | null;
  /** Asks for the debrief again, with the answer in it. */
  reload: () => void;
}

/** What nobody noted on the day. Shown as gaps, and never filled in by guessing. */
export function Gaps({ cook, gaps, by, reload }: GapsProps) {
  const page = useGaps(cook, by, reload);
  return (
    <Section>
      <SectionTitle>Gaps in the record</SectionTitle>
      {gaps.length === 0 ? (
        <p>Nothing is missing from this record.</p>
      ) : (
        <Caption>
          Details nobody noted on the day. Say who you are under Quick things, then answer any you
          can.
        </Caption>
      )}
      <Notice>{page.problem}</Notice>
      {gaps.map((gap) => (
        <Gap key={`${gap.about}${gap.text}`} gap={gap} page={page} ready={by !== null} />
      ))}
    </Section>
  );
}

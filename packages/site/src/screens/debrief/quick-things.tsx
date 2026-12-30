import { AddLine } from '../../components/add-line.tsx';
import { Card } from '../../components/card.tsx';
import { Choices } from '../../components/choices.tsx';
import { FoodPhotos } from '../../components/food-photos.tsx';
import { HeartsFor } from '../../components/hearts-for.tsx';
import { Section } from '../../components/layout.tsx';
import { Notice } from '../../components/notice.tsx';
import { PhotoPicker } from '../../components/photo-picker.tsx';
import { Select } from '../../components/select.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import type { DebriefView } from '../../debrief/debrief-view.ts';
import { VERDICT_OPTIONS, type QuickThings as Quick } from '../../debrief/use-quick-things.ts';

function Line({ quick }: { quick: Quick }) {
  return (
    <Card>
      <Choices
        label="Who is this from?"
        options={quick.people}
        selected={quick.by}
        onSelect={quick.setBy}
      />
      <Choices
        label="Next time"
        options={VERDICT_OPTIONS}
        selected={quick.verdict}
        onSelect={quick.setVerdict}
      />
      <AddLine
        label="One line to remember"
        action="Save the line"
        onAdd={quick.saveLine}
        disabled={quick.saving || quick.by === null}
      />
    </Card>
  );
}

/** A heart, a line and a photo, for the whole meal or one dish. None of it needs an assistant. */
export function QuickThings({ quick, photos }: { quick: Quick; photos: DebriefView['photos'] }) {
  const { about } = quick;
  return (
    <Section>
      <SectionTitle>Quick things</SectionTitle>
      {about && (
        <>
          <Select
            label="About"
            options={quick.subjects}
            selected={quick.selectedSubject}
            onSelect={quick.selectSubject}
          />
          <HeartsFor target={about.target} name={about.name} />
          <Line quick={quick} />
          <PhotoPicker
            onPick={([photo]) => photo && quick.savePhoto(photo)}
            disabled={quick.saving}
          >
            Add a photo of the food
          </PhotoPicker>
          <Caption>
            Photos are of the food, not of people. The newest one of a dish is its picture in
            Recipes. You choose below which are public.
          </Caption>
        </>
      )}
      <Notice>{quick.problem}</Notice>
      <FoodPhotos photos={photos} remove={quick.removePhoto} disabled={quick.saving} />
    </Section>
  );
}

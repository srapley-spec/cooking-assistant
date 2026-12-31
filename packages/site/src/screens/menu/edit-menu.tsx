import type { Course } from '@cooking-assistant/core';
import { AddLine } from '../../components/add-line.tsx';
import { Button } from '../../components/button.tsx';
import { ButtonRow } from '../../components/button-row.tsx';
import { Card } from '../../components/card.tsx';
import { ConfirmButton } from '../../components/confirm-button.tsx';
import { DishAllergens } from '../../components/dish-allergens.tsx';
import { Field } from '../../components/field.tsx';
import { FilingChoices } from '../../components/filing-choices.tsx';
import { Section, SideBySide } from '../../components/layout.tsx';
import { LoadedView } from '../../components/loaded-view.tsx';
import { Notice } from '../../components/notice.tsx';
import { OrderedRows } from '../../components/ordered-rows.tsx';
import { Page } from '../../components/page.tsx';
import { Caption, SectionTitle } from '../../components/text.tsx';
import { dishesOnCourse, unsaidOfAllergens } from '../../menu/dish-offers.ts';
import {
  dishesOf,
  withCourse,
  withCourseEarlier,
  withCourseName,
  withDish,
  withDishEarlier,
  withoutCourse,
  withoutDish,
} from '../../menu/edit-menu.ts';
import type { EditMenuPage, OpenMenuEdit } from '../../menu/use-edit-menu-page.ts';
import { AddDish } from './add-dish.tsx';

interface EditProps {
  open: OpenMenuEdit;
  page: EditMenuPage;
}

interface CourseProps extends EditProps {
  course: Course;
  isFirst: boolean;
}

function CourseButtons({ course: { id, name }, isFirst, open: { edit }, page }: CourseProps) {
  return (
    <ButtonRow>
      <Button
        label={`Move course up: ${name}`}
        unavailable={isFirst}
        onPress={() => page.change(withCourseEarlier(edit, id))}
      >
        Move course up
      </Button>
      <ConfirmButton
        label={`Remove course: ${name}`}
        sure="Yes, remove it"
        onConfirm={() => page.change(withoutCourse(edit, id))}
      >
        Remove course
      </ConfirmButton>
    </ButtonRow>
  );
}

function CourseCard(props: CourseProps) {
  const { course, open, page } = props;
  const { edit, catalogue } = open;
  const { id, name } = course;
  return (
    <Card label={name}>
      <Field
        label="Course"
        value={name}
        onInput={(text) => page.change(withCourseName(edit, id, text))}
      />
      {course.dishes.length === 0 && <Caption>Nothing here yet.</Caption>}
      <OrderedRows
        rows={dishesOnCourse(course, catalogue).map(({ id: dish, name: title, ...known }) => ({
          id: dish,
          title,
          about: <DishAllergens {...known} />,
        }))}
        onEarlier={(dish) => page.change(withDishEarlier(edit, id, dish))}
        onRemove={(dish) => page.change(withoutDish(edit, dish))}
      />
      <AddDish
        course={course}
        onMenu={dishesOf(edit)}
        catalogue={catalogue}
        onAdd={(dish) => page.change(withDish(edit, id, dish))}
      />
      <CourseButtons {...props} />
    </Card>
  );
}

function Courses({ open, page }: EditProps) {
  const { edit, catalogue } = open;
  const unsaid = unsaidOfAllergens(edit, catalogue);
  return (
    <Section>
      <SectionTitle>Courses</SectionTitle>
      <Caption>In the order you serve them. A course left with no dishes is not saved.</Caption>
      {unsaid && <Caption>{unsaid}</Caption>}
      {edit.courses.map((course, at) => (
        <CourseCard key={course.id} course={course} isFirst={at === 0} open={open} page={page} />
      ))}
      <Card>
        <AddLine
          label="Another course"
          action="Add course"
          onAdd={(name) => {
            page.change(withCourse(edit, name));
            return true;
          }}
        />
      </Card>
    </Section>
  );
}

function Save({ open: { missing, isChanged }, page }: EditProps) {
  const canSave = [page.saving, !isChanged, missing].every((reason) => !reason);
  return (
    <>
      <Notice>{page.problem ?? missing}</Notice>
      <Button kind="primary" disabled={!canSave} onPress={page.save}>
        {page.saving ? 'Saving the menu' : 'Save the menu'}
      </Button>
      {isChanged && (
        <ConfirmButton disabled={page.saving} sure="Yes, undo them all" onConfirm={page.startAgain}>
          Undo all changes
        </ConfirmButton>
      )}
    </>
  );
}

function Ready({ open, page }: EditProps) {
  const { edit, catalogue } = open;
  // While it is being saved nothing can be changed, because it would not be in what was sent.
  return (
    <div class="section" inert={page.saving}>
      <Notice>{page.notice}</Notice>
      <Field
        label="Name of the menu"
        value={edit.name}
        autocomplete="off"
        onInput={(name) => page.change({ ...edit, name })}
      />
      <Caption>Menus are public, like recipes. Leave out anything about people.</Caption>
      <SideBySide
        first={<Courses open={open} page={page} />}
        second={
          <>
            <Card label="Where it is filed">
              <FilingChoices
                categories={catalogue.categories}
                filing={edit.filing}
                onChange={(filing) => page.change({ ...edit, filing })}
              />
            </Card>
            <Save open={open} page={page} />
          </>
        }
      />
    </div>
  );
}

/** Makes a menu, or changes one: its courses in order, and the dishes in each. */
export function EditMenuScreen({ page }: { page: EditMenuPage }) {
  return (
    <Page title={page.isNew ? 'Make a menu' : 'Change the menu'} current="recipes" wide>
      <LoadedView state={page.state}>{(open) => <Ready open={open} page={page} />}</LoadedView>
    </Page>
  );
}

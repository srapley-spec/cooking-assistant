import type { Course } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import type { Catalogue } from '../../catalogue/catalogue.ts';
import { Button } from '../../components/button.tsx';
import { Choices } from '../../components/choices.tsx';
import { DishAllergens } from '../../components/dish-allergens.tsx';
import { Field } from '../../components/field.tsx';
import { OfferRow } from '../../components/offer-row.tsx';
import { Rows } from '../../components/rows.tsx';
import { Caption } from '../../components/text.tsx';
import { dishOffers, typeForCourse, type DishOffers } from '../../menu/dish-offers.ts';

interface AddDishProps {
  course: Course;
  /** Every dish on the menu, in any course. */
  onMenu: string[];
  catalogue: Catalogue;
  onAdd: (dish: string) => void;
}

function Offers({ found, course, onAdd }: Pick<AddDishProps, 'onAdd'> & Named) {
  return (
    <>
      <Rows>
        {found.offers.map(({ id, name, ...known }) => (
          <OfferRow
            key={id}
            text={name}
            action="Add"
            label={`Add ${name} to ${course}`}
            onPress={() => onAdd(id)}
          >
            <DishAllergens {...known} />
          </OfferRow>
        ))}
      </Rows>
      <div role="status">{found.note && <Caption>{found.note}</Caption>}</div>
      {found.alreadyOn && <Caption>{found.alreadyOn}</Caption>}
      {found.unsaid && <Caption>{found.unsaid}</Caption>}
    </>
  );
}

interface Named {
  found: DishOffers;
  course: string;
}

function Search({ course: { name }, onMenu, catalogue, onAdd }: AddDishProps) {
  const [text, setText] = useState('');
  const [typeOfMeal, setTypeOfMeal] = useState(() => typeForCourse(catalogue, name));
  return (
    <>
      <Field
        label={`Search your recipes for ${name}`}
        hideLabel
        search
        placeholder="Search your recipes"
        value={text}
        onInput={setText}
      />
      <Choices
        label="Type of meal"
        hideLabel
        oneLine
        options={[
          { id: '', label: 'All' },
          ...catalogue.categories.typeOfMeal.map((type) => ({ id: type, label: type })),
        ]}
        selected={typeOfMeal}
        onSelect={setTypeOfMeal}
      />
      <Offers
        found={dishOffers(catalogue, onMenu, { text, typeOfMeal })}
        course={name}
        onAdd={onAdd}
      />
    </>
  );
}

/** Stays open while dishes are added, so that a course of several is quick to fill. */
export function AddDish(props: AddDishProps) {
  const [open, setOpen] = useState(false);
  const { name } = props.course;
  return (
    <>
      <Button
        expanded={open}
        label={open ? `Done adding to ${name}` : `Add a dish to ${name}`}
        onPress={() => setOpen(!open)}
      >
        {open ? 'Done adding' : 'Add a dish'}
      </Button>
      {open && <Search {...props} />}
    </>
  );
}

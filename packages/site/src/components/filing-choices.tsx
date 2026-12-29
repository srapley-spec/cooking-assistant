import {
  asWritten,
  FILING_LISTS,
  filingNames,
  type Categories,
  type Filing,
  type FilingList,
} from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { AddLine } from './add-line.tsx';
import { Button } from './button.tsx';
import { ManyChoices } from './choices.tsx';
import './filing.css';
import { Caption } from './text.tsx';

const WORDS: Record<FilingList, { label: string; another: string }> = {
  typeOfMeal: { label: 'Type of meal', another: 'Another type of meal' },
  timeOfYear: { label: 'Time of year', another: 'Another time of year' },
};

interface OneListProps {
  list: FilingList;
  /** Every name there is to choose from. */
  names: string[];
  chosen: string[];
  onChange: (chosen: string[]) => void;
}

function OneList({ list, names, chosen, onChange }: OneListProps) {
  const [adding, setAdding] = useState(false);
  const { label, another } = WORDS[list];
  const set = (name: string, on: boolean) => {
    const others = chosen.filter((held) => held !== name);
    onChange(on ? [...others, name] : others);
  };
  return (
    <div class="filing">
      <ManyChoices
        label={label}
        options={names.map((name) => ({ id: name, label: name }))}
        selected={chosen}
        onToggle={set}
      />
      <div>
        <Button
          label={`Something else: ${label}`}
          expanded={adding}
          onPress={() => setAdding(!adding)}
        >
          Something else
        </Button>
      </div>
      {adding && (
        <>
          <AddLine
            label={another}
            action="Add"
            onAdd={(typed) => {
              set(asWritten(names, typed), true);
              return true;
            }}
          />
          <Caption>These names are public. Leave out anything about people.</Caption>
        </>
      )}
    </div>
  );
}

interface FilingChoicesProps {
  categories: Categories;
  filing: Filing;
  onChange: (filing: Filing) => void;
}

/** Where a recipe is filed: any number of names on each list, and new ones added on the spot. */
export function FilingChoices({ categories, filing, onChange }: FilingChoicesProps) {
  const known = filingNames(categories);
  return (
    <>
      {FILING_LISTS.map((list) => (
        <OneList
          key={list}
          list={list}
          names={[...new Set([...known[list], ...filing[list]])]}
          chosen={filing[list]}
          onChange={(chosen) => onChange({ ...filing, [list]: chosen })}
        />
      ))}
    </>
  );
}

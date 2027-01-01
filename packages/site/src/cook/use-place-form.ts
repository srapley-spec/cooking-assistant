import type { ProbePut } from '@cooking-assistant/core';
import { useState } from 'preact/hooks';
import { parseNumber } from '../format/parse.ts';
import {
  laterText,
  NO_KIND,
  probePut,
  safetyText,
  swapText,
  type ProbePlacesView,
  type ProbeRow,
} from './probe-places.ts';

/** A part of the food that the recipe does not name. */
export interface NewPart {
  label: string;
  setLabel: (label: string) => void;
  target: string;
  setTarget: (target: string) => void;
  kind: string;
  setKind: (kind: string) => void;
  safety: string | null;
}

export interface PlaceForm {
  picked: string;
  pick: (id: string) => void;
  /** Null unless a new part was picked. */
  part: NewPart | null;
  /** What happens to another probe, or why there is nothing to save. */
  note: string | null;
  /** Undefined while there is nothing to save. */
  put: ProbePut | null | undefined;
}

const noteFor = (...choice: Parameters<typeof laterText>) =>
  laterText(...choice) ?? swapText(...choice);

const isChange = (view: ProbePlacesView, row: ProbeRow, picked: string) =>
  picked !== row.chosen && laterText(view, row, picked) === null;

export function usePlaceForm(view: ProbePlacesView, row: ProbeRow): PlaceForm {
  const [picked, pick] = useState(row.chosen);
  const [label, setLabel] = useState('');
  const [typed, setTarget] = useState<string | null>(null);
  const [chosen, setKind] = useState<string | null>(null);
  const place = view.places[picked];
  const target = typed ?? String(place?.target ?? '');
  const kind = chosen ?? place?.food ?? NO_KIND;
  const safety = safetyText(view.rules[kind]);
  const put = probePut(view, picked, { label, target: parseNumber(target), kind });
  return {
    ...{ picked, pick },
    part:
      place?.label === null ? { label, setLabel, target, setTarget, kind, setKind, safety } : null,
    note: noteFor(view, row, picked),
    put: isChange(view, row, picked) ? put : undefined,
  };
}

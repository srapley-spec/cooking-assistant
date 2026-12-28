import { useState } from 'preact/hooks';
import type { DraftField } from '../draft/draft-fields.ts';
import type { DraftLine } from '../draft/draft-view.ts';
import { Button } from './button.tsx';
import './draft-line.css';
import { Field } from './field.tsx';
import { StatusFlag, TagRow } from './status-flag.tsx';
import { Caption } from './text.tsx';
import { TextArea } from './text-area.tsx';

/** What a line needs from whoever keeps the changes. */
export interface LineEditing {
  textOf: (field: DraftField) => string;
  type: (field: DraftField, text: string) => void;
  problemWith: (field: DraftField) => string | undefined;
}

function EditField({ field, on }: { field: DraftField; on: LineEditing }) {
  const Box = field.kind === 'lines' ? TextArea : Field;
  const problem = on.problemWith(field);
  return (
    <div>
      <Box
        label={field.label}
        value={on.textOf(field)}
        onInput={(text) => on.type(field, text)}
        {...(field.kind === 'number' && { numeric: true })}
      />
      {problem && <StatusFlag tone="unconfirmed" text={problem} />}
    </div>
  );
}

function Said({ line }: { line: DraftLine }) {
  return (
    <div class="draft-line__said">
      <p>{line.text}</p>
      {line.detail.map((text) => (
        <Caption key={text}>{text}</Caption>
      ))}
      <TagRow tags={line.facts} />
      {line.flag && <StatusFlag {...line.flag} />}
      {line.notes.map((note) => (
        <p key={note} class="draft-line__note">{`Check: ${note}`}</p>
      ))}
    </div>
  );
}

interface DraftLineProps {
  line: DraftLine;
  on: LineEditing;
  /** Given only where taking the line away makes sense. */
  remove?: () => void;
}

/** One line of a draft: read it, and correct it in place. */
export function DraftLineRow({ line, on, remove }: DraftLineProps) {
  const [open, setOpen] = useState(false);
  return (
    <li class="row draft-line">
      <div class="draft-line__head">
        <Said line={line} />
        <Button
          label={`${open ? 'Close' : 'Change'}: ${line.text}`}
          expanded={open}
          onPress={() => setOpen(!open)}
        >
          {open ? 'Close' : 'Change'}
        </Button>
      </div>
      {open && (
        <div class="draft-line__fields">
          {line.fields.map((field) => (
            <EditField key={field.path} field={field} on={on} />
          ))}
          {remove && (
            <Button label={`Remove: ${line.text}`} onPress={remove}>
              Remove
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

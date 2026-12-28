import { classes } from './classes.ts';
import './probe-tile.css';
import { Caption, Label } from './text.tsx';

export interface ProbeTileProps {
  number: number;
  label: string;
  reading: string;
  /** One line on what the reading means. */
  meaning: string;
  /** Too old to trust, or never received. */
  stale: boolean;
  /** Food kept hot that has cooled too far. */
  unsafe: boolean;
}

function ProbeTile({ number, label, reading, meaning, stale, unsafe }: ProbeTileProps) {
  return (
    <li class={classes('probe', stale && 'probe--stale', unsafe && 'probe--unsafe')}>
      <Label tone={unsafe ? 'safety' : 'muted'}>{`${label} · P${number}`}</Label>
      <p class="probe__reading">{reading}</p>
      <Caption>{meaning}</Caption>
    </li>
  );
}

export function ProbeTiles({ probes }: { probes: ProbeTileProps[] }) {
  if (probes.length === 0) return null;
  return (
    <ul class="probes" aria-label="Probes">
      {probes.map((probe) => (
        <ProbeTile key={probe.number} {...probe} />
      ))}
    </ul>
  );
}

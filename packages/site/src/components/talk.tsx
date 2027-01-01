/** A conversation: what was said, what came back, and the box to answer in. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { classes } from './classes.ts';
import './talk.css';

interface TalkProps {
  /** Everything said, oldest first. */
  said: ComponentChildren;
  /** What the newest reply offers to do. It has its own side of an iPad. */
  offers: ComponentChildren;
  box: ComponentChildren;
}

export function Talk({ said, offers, box }: TalkProps) {
  return (
    <div class={classes('talk', Boolean(offers) && 'talk--with-ideas')}>
      <div class="talk__said">{said}</div>
      {offers && <div class="talk__ideas talk__ideas--newest">{offers}</div>}
      {box && <div class="talk__box">{box}</div>}
    </div>
  );
}

export const Asked = ({ children }: { children: string }) => <p class="talk__asked">{children}</p>;

/** An earlier reply in one line, so that it does not compete with the newest. */
export function Earlier({ line, children }: { line: string; children: ComponentChildren }) {
  return (
    <details class="talk__earlier">
      <summary>{line}</summary>
      <div class="talk__ideas">{children}</div>
    </details>
  );
}

export const Ways = ({ children }: { children: ComponentChildren }) => (
  <div class="talk__ways">{children}</div>
);

/** Moves what it is on to the top of the screen, each time `shows` changes to something. */
function useAtTop(shows: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shows) ref.current?.scrollIntoView({ block: 'start' });
  }, [shows]);
  return ref;
}

/** A question too tall for the box, which stays at the foot of the screen and would be cut off. */
export const AtTop = ({ children }: { children: ComponentChildren }) => (
  <div ref={useAtTop(true)} class="talk__turn">
    {children}
  </div>
);

/**
 * Always present, so that a screen reader hears each reply arrive. `shows` is what it shows: when
 * that changes it moves to the top, because the ideas under it would otherwise hide it.
 */
export function NewestTurn({ shows, children }: { shows: unknown; children: ComponentChildren }) {
  return (
    <div ref={useAtTop(shows)} class="talk__turn" role="status">
      {children}
    </div>
  );
}

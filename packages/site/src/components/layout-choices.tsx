import type { Layout } from '../library/filters.ts';
import { Choices, type Option } from './choices.tsx';

const LAYOUTS: Option<Layout>[] = [
  { id: 'list', label: 'List' },
  { id: 'cards', label: 'Cards' },
];

interface LayoutChoicesProps {
  label: string;
  layout: Layout | undefined;
  onChoose: (layout: Layout) => void;
}

/** Whether recipes are a list or cards to swipe through. */
export function LayoutChoices({ label, layout, onChoose }: LayoutChoicesProps) {
  return <Choices label={label} options={LAYOUTS} selected={layout ?? null} onSelect={onChoose} />;
}

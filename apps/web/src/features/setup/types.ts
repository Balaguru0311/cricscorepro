import type { Draft } from './draft';

export interface StepProps {
  draft: Draft;
  onChange: (next: Draft) => void;
}

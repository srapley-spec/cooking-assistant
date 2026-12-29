import { Card } from './card.tsx';
import { StatusFlag, Tag, type Flag } from './status-flag.tsx';
import { CardTitle } from './text.tsx';
import './method-list.css';

export interface MethodStep {
  id: string;
  text: string;
  detail: string[];
  /** Facts about the step: its length, equipment and setting. */
  facts: string[];
  flag: Flag | undefined;
}

export interface MethodStage {
  name: string | null;
  when: string | null;
  steps: MethodStep[];
}

function Step({ step }: { step: MethodStep }) {
  return (
    <li>
      <div class="method__step">
        <p>{step.text}</p>
        {step.detail.length > 0 && (
          <ul class="method__detail">
            {step.detail.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {(step.facts.length > 0 || step.flag) && (
          <div class="tag-row">
            {step.facts.map((fact) => (
              <Tag key={fact} text={fact} />
            ))}
            {step.flag && <StatusFlag {...step.flag} />}
          </div>
        )}
      </div>
    </li>
  );
}

export function MethodList({ stages }: { stages: MethodStage[] }) {
  return (
    <>
      {stages.map((stage, index) => (
        <Card key={stage.name ?? index}>
          {stage.name && (
            <div class="method__stage">
              <CardTitle>{stage.name}</CardTitle>
              {stage.when && <Tag text={stage.when} />}
            </div>
          )}
          <ol class="method">
            {stage.steps.map((step) => (
              <Step key={step.id} step={step} />
            ))}
          </ol>
        </Card>
      ))}
    </>
  );
}

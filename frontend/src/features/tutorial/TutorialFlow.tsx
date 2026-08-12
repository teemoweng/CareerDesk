import { useState } from "react";
import { useLocalizer } from "../../i18n/useLocalizer";
import type { TutorialFlowStep } from "./tutorialCatalog";

export function TutorialFlow({ steps }: { steps: readonly TutorialFlowStep[] }) {
  const l = useLocalizer();
  const [selectedStepId, setSelectedStepId] = useState(steps[0]?.id ?? null);

  if (steps.length === 0) return null;

  const selectedStep = steps.find((step) => step.id === selectedStepId) ?? steps[0];

  return (
    <section aria-labelledby="tutorial-flow-heading" className="border-y border-line py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="tutorial-flow-heading" className="text-sm font-semibold text-ink">
          {l("功能实现链", "Feature implementation chain")}
        </h3>
        <p className="text-xs text-ink-3">
          {l("先看全链路，再进入正文", "See the whole chain before reading")}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="list">
        {steps.map((step, index) => {
          const selected = step.id === selectedStep.id;
          return (
            <div key={step.id} className="flex min-w-0 items-center gap-2" role="listitem">
              {index > 0 && <span className="text-xs text-ink-3" aria-hidden="true">→</span>}
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => setSelectedStepId(step.id)}
                className={`min-w-0 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                  selected
                    ? "border-accent bg-accent text-accent-ink"
                    : "border-line bg-panel text-ink-2 hover:border-line-strong hover:bg-panel-2 hover:text-ink"
                }`}
              >
                {l(step.titleZh, step.titleEn)}
              </button>
            </div>
          );
        })}
      </div>

      <div
        aria-live="polite"
        aria-atomic="true"
        className="mt-4 border-l-2 border-info bg-info-soft px-4 py-3"
      >
        <p className="text-sm leading-relaxed text-ink-2">
          {l(selectedStep.responsibilityZh, selectedStep.responsibilityEn)}
        </p>
        {selectedStep.sourceRefs.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-semibold text-ink">
              {l("关键源码", "Source references")}
            </p>
            <ul className="mt-1.5 space-y-1">
              {selectedStep.sourceRefs.map((sourceRef) => (
                <li key={sourceRef} className="min-w-0 text-xs text-ink-2">
                  <code className="break-all font-mono">{sourceRef}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

import { Check, X } from "lucide-react";
import {
  formatTokens,
  sampleAssessment,
  type SampleStep,
} from "./sample-assessment";

export function SampleTokenMeter({
  spent,
  compact = false,
}: {
  spent: number;
  compact?: boolean;
}) {
  const usage =
    formatTokens(spent) + " / " + formatTokens(sampleAssessment.budget);

  return (
    <div className="home-token-meter">
      <div>
        {compact ? (
          <span>{usage} tokens</span>
        ) : (
          <>
            <span>Tokens used</span>
            <b>{usage}</b>
          </>
        )}
      </div>
      <meter
        min={0}
        max={sampleAssessment.budget}
        value={spent}
        aria-label="Sample token usage"
      />
    </div>
  );
}

export function AssessmentMock({ step }: { step: SampleStep }) {
  const { publicCases, regression } = sampleAssessment;

  if (step.result === "pending") {
    return (
      <div className="home-step-example">
        <h4>Example prompt</h4>
        <blockquote>“{step.prompt}”</blockquote>
      </div>
    );
  }

  if (step.result === "build") {
    return (
      <div className="home-step-example">
        <h4 className="home-test-pass">
          <Check size={16} aria-hidden="true" /> {publicCases.length} sample
          tests passed
        </h4>
        <p>A job due now retries right away.</p>
      </div>
    );
  }

  return (
    <div className="home-step-example">
      <h4>Job due now</h4>
      <dl className="home-fix-results">
        <div>
          <dt>Before</dt>
          <dd className="home-test-fail">
            <X size={15} aria-hidden="true" /> {regression.actualBehavior}
          </dd>
        </div>
        <div>
          <dt>After</dt>
          <dd className="home-test-pass">
            <Check size={15} aria-hidden="true" /> {regression.test.behavior}
          </dd>
        </div>
      </dl>
    </div>
  );
}

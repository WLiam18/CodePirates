import { Check, Code2, MessageSquare, Minus } from "lucide-react";
import {
  formatTokens,
  sampleAssessment,
  type SampleStep,
} from "./sample-assessment";

export function SampleTokenMeter({ spent }: { spent: number }) {
  return (
    <div className="home-token-meter">
      <div>
        <span>Tokens used</span>
        <b>
          {formatTokens(spent)} / {formatTokens(sampleAssessment.budget)}
        </b>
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
  const task = sampleAssessment;

  return (
    <div className="home-assessment-mock">
      <div className="home-mock-toolbar">
        <span>
          <Code2 size={18} aria-hidden="true" /> <b>{task.task}</b>
        </span>
        <span className="home-mock-meta">
          {task.language} <span className="home-sample-label">Sample</span>
        </span>
      </div>
      <div className="home-mock-columns">
        <div className="home-mock-prompt">
          <p>{task.description}</p>
          <code className="home-mock-signature">{task.signature}</code>
          <div className="home-mock-chat">
            <h4>
              <MessageSquare size={16} aria-hidden="true" /> {step.speaker}
            </h4>
            <blockquote>{step.prompt}</blockquote>
          </div>
        </div>
        <div className="home-mock-results">
          <h4>Public tests</h4>
          <ul>
            {task.publicCases.map((test) => (
              <li key={test.name}>
                <span>{test.name}</span>
                <code>{test.expected}</code>
                <span
                  className={
                    step.result === "pending"
                      ? "home-test-pending"
                      : "home-test-pass"
                  }
                >
                  {step.result === "pending" ? (
                    <Minus size={14} role="img" aria-label="Pending" />
                  ) : (
                    <Check size={14} role="img" aria-label="Pass" />
                  )}
                </span>
              </li>
            ))}
          </ul>
          {step.result === "repaired" && (
            <p className="home-mock-repair">
              {task.regression.test.name} returned{" "}
              <code>{task.regression.actual}</code>. The repaired adapter
              returns <code>{task.regression.test.expected}</code>.
            </p>
          )}
        </div>
      </div>
      <SampleTokenMeter spent={step.spent} />
    </div>
  );
}

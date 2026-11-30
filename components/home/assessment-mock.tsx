import { Check, Code2, MessageSquare, X } from "lucide-react";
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
  const { regression } = task;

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
          <div className="home-mock-chat">
            <h4>
              <MessageSquare size={16} aria-hidden="true" /> {step.speaker}
            </h4>
            <blockquote>{step.prompt}</blockquote>
          </div>
        </div>
        <div className="home-mock-results">
          {step.result === "repaired" ? (
            <>
              <h4>{regression.test.name} test</h4>
              <dl className="home-mock-case-list">
                <div>
                  <dt>Before the fix</dt>
                  <dd className="home-test-fail">
                    <X size={15} aria-hidden="true" />
                    {regression.actualBehavior}
                    <span className="home-sr-only">Failed</span>
                  </dd>
                </div>
                <div>
                  <dt>After the fix</dt>
                  <dd className="home-test-pass">
                    <Check size={15} aria-hidden="true" />
                    {regression.test.behavior}
                    <span className="home-sr-only">Passed</span>
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <>
              <h4>
                {step.result === "build"
                  ? `All ${task.publicCases.length} sample tests passed`
                  : "Expected behavior"}
              </h4>
              <dl className="home-mock-case-list">
                {task.publicCases.map((test) => (
                  <div key={test.name}>
                    <dt>{test.name}</dt>
                    <dd>
                      {test.behavior}
                      {step.result === "build" && (
                        <Check
                          className="home-test-pass"
                          size={15}
                          aria-hidden="true"
                        />
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>
      </div>
      <SampleTokenMeter spent={step.spent} />
    </div>
  );
}

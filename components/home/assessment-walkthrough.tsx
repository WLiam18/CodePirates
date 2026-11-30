"use client";

import {
  ArrowRight,
  Bug,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Code2,
  MessageSquareText,
  Pause,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

const stages = [
  {
    label: "Prompt",
    icon: MessageSquareText,
    title: "Say what the code needs to do.",
    detail:
      "A good first prompt names the output and the edge case that matters. The candidate reviews the proposed change before applying it.",
  },
  {
    label: "Test",
    icon: ClipboardCheck,
    title: "Check the behavior with evidence.",
    detail:
      "Public tests show what the code actually does. A passing build opens the debug round with a reproducible regression.",
  },
  {
    label: "Debug",
    icon: Bug,
    title: "Explain why the result changed.",
    detail:
      "The build solution is frozen. The candidate traces the mismatch to the editable adapter, then asks for a focused repair.",
  },
] as const;
const stepTime = 5400;

export function AssessmentWalkthrough() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [inView, setInView] = useState(false);
  const walkthrough = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const stage = stages[active];

  useEffect(() => {
    if (!walkthrough.current) return;
    const intersection = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.2 },
    );
    intersection.observe(walkthrough.current);
    return () => intersection.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView) return;
    const timer = window.setTimeout(() => {
      if (active >= stages.length - 1) setPlaying(false);
      else setActive(active + 1);
    }, stepTime);
    return () => window.clearTimeout(timer);
  }, [active, playing, inView]);

  function activate(index: number, focus = false) {
    setPlaying(false);
    setActive(index);
    if (focus) tabRefs.current[index]?.focus();
  }

  function keys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next;
    switch (event.key) {
      case "ArrowLeft":
        next = (index + stages.length - 1) % stages.length;
        break;
      case "ArrowRight":
        next = (index + 1) % stages.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = stages.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    activate(next, true);
  }

  function toggle() {
    if (!playing && active === stages.length - 1) setActive(0);
    setPlaying((value) => !value);
  }

  return (
    <div className="home-walkthrough" id="workflow-steps" ref={walkthrough}>
      <div className="home-walkthrough-top">
        <div
          className="home-demo-tabs"
          role="tablist"
          aria-label="Example assessment steps"
        >
          {stages.map(({ label, icon: Icon }, index) => (
            <button
              type="button"
              role="tab"
              id={`home-step-${index}`}
              aria-controls="home-example"
              aria-selected={active === index}
              tabIndex={active === index ? 0 : -1}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              key={label}
              onClick={() => activate(index)}
              onKeyDown={(event) => keys(event, index)}
            >
              <Icon size={17} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="home-demo-play"
          aria-label={playing ? "Pause walkthrough" : "Play walkthrough"}
          onClick={toggle}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
          <span>{playing ? "Pause" : "Play walkthrough"}</span>
        </button>
      </div>
      <div className="home-demo-progress" aria-hidden="true">
        {stages.map(({ label }, index) => (
          <span key={label}>
            <i
              className={
                index < active
                  ? "is-past"
                  : index === active
                    ? "is-current"
                    : undefined
              }
              data-running={
                (index === active && playing && inView) || undefined
              }
            />
          </span>
        ))}
      </div>
      <div
        className="home-demo-panel"
        id="home-example"
        role="tabpanel"
        aria-labelledby={`home-step-${active}`}
        tabIndex={0}
      >
        <div key={stage.label} className="home-demo-scene">
          <div className="home-demo-summary">
            <h3>{stage.title}</h3>
            <p>{stage.detail}</p>
            {active < stages.length - 1 ? (
              <button
                type="button"
                className="home-demo-next"
                onClick={() => activate(active + 1, true)}
              >
                Next step <ChevronRight size={17} />
              </button>
            ) : (
              <Link className="home-demo-next" href="/assessments">
                Open an assessment <ArrowRight size={16} />
              </Link>
            )}
          </div>
          <div className="home-demo-sample">
            <div className="home-demo-label">
              <Code2 size={17} /> <strong>Retry Scheduler</strong>
              <span>Example assessment</span>
            </div>
            {active === 0 ? (
              <>
                <div className="home-demo-note">
                  <MessageSquareText size={18} />
                  <p>
                    Implement <code>solve</code> using integer timestamps in
                    seconds. A retry due now or overdue returns <code>0</code>.
                    If no attempts remain, return <code>None</code>.
                  </p>
                </div>
                <div className="home-demo-foot">
                  <CircleHelp size={15} /> Check the due-now boundary and
                  exhausted retries.
                </div>
              </>
            ) : active === 1 ? (
              <ul
                className="home-demo-tests"
                aria-label="Example public test results"
              >
                <li>
                  <span>Future retry</span>
                  <code>40</code>
                  <span>
                    <Check size={15} /> Pass
                  </span>
                </li>
                <li>
                  <span>Due now</span>
                  <code>0</code>
                  <span>
                    <Check size={15} /> Pass
                  </span>
                </li>
                <li>
                  <span>Attempts exhausted</span>
                  <code>None</code>
                  <span>
                    <Check size={15} /> Pass
                  </span>
                </li>
              </ul>
            ) : (
              <>
                <div className="home-demo-mismatch">
                  <span>
                    Expected <code>0</code>
                  </span>
                  <span>
                    Actual <code>None</code>
                  </span>
                </div>
                <div className="home-demo-note home-demo-debug">
                  <MessageSquareText size={18} />
                  <p>
                    The adapter turns a valid zero into <code>None</code>.
                    Preserve zero and leave exhausted retries unchanged.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

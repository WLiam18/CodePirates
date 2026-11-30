"use client";

import {
  ArrowRight,
  Bug,
  ClipboardCheck,
  MessageSquare,
  Pause,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AssessmentMock, SampleTokenMeter } from "./assessment-mock";
import { sampleAssessment, sampleSteps } from "./sample-assessment";

const icons = [MessageSquare, ClipboardCheck, Bug];
const stepDuration = 3400;

export function AssessmentWalkthrough() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const walkthrough = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const step = sampleSteps[active];

  useEffect(() => {
    const element = walkthrough.current;
    if (!element || !playing) return;

    let visible = false;
    let timer = 0;
    function update() {
      window.clearTimeout(timer);
      if (visible && !document.hidden) {
        timer = window.setTimeout(() => {
          if (active < sampleSteps.length - 1) setActive(active + 1);
          else setPlaying(false);
        }, stepDuration);
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        update();
      },
      { threshold: 0.2 },
    );
    observer.observe(element);
    document.addEventListener("visibilitychange", update);

    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [active, playing]);

  function select(index: number, focus = false) {
    setPlaying(false);
    setActive(index);
    if (focus) tabs.current[index]?.focus();
  }

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const length = sampleSteps.length;
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
        next = (index + length - 1) % length;
        break;
      case "ArrowRight":
        next = (index + 1) % length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    select(next, true);
  }

  function togglePlayback() {
    if (!playing && active === sampleSteps.length - 1) setActive(0);
    setPlaying(!playing);
  }

  return (
    <div className="home-walkthrough" id="workflow-steps" ref={walkthrough}>
      <div className="home-walkthrough-controls">
        <div role="tablist" aria-label="Sample assessment steps">
          {sampleSteps.map(({ label }, index) => {
            const Icon = icons[index];
            return (
              <button
                type="button"
                role="tab"
                id={"home-step-" + index}
                key={label}
                aria-controls="home-step-panel"
                aria-selected={active === index}
                tabIndex={active === index ? 0 : -1}
                ref={(element) => {
                  tabs.current[index] = element;
                }}
                onClick={() => select(index)}
                onKeyDown={(event) => handleKeys(event, index)}
              >
                <Icon size={16} aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="home-walkthrough-play"
          onClick={togglePlayback}
          aria-label={playing ? "Pause walkthrough" : "Play walkthrough"}
        >
          {playing ? (
            <Pause size={16} aria-hidden="true" />
          ) : (
            <Play size={16} aria-hidden="true" />
          )}
          <span>{playing ? "Pause" : "Play"}</span>
        </button>
      </div>
      <div className="home-walkthrough-task">
        <div>
          <strong>{sampleAssessment.task}</strong>
          <span>Sample task</span>
        </div>
        <p>{sampleAssessment.description}</p>
      </div>
      <div
        id="home-step-panel"
        className="home-walkthrough-panels"
        role="tabpanel"
        aria-labelledby={"home-step-" + active}
        aria-live={playing ? "off" : "polite"}
        tabIndex={0}
      >
        {sampleSteps.map((slide, index) => (
          <div
            key={slide.label}
            className="home-walkthrough-slide"
            data-active={index === active || undefined}
            aria-hidden={index !== active || undefined}
            inert={index !== active}
          >
            <div className="home-step-copy">
              <h3>{slide.title}</h3>
              <p>{slide.description}</p>
            </div>
            <AssessmentMock step={slide} />
          </div>
        ))}
      </div>
      <div className="home-walkthrough-footer">
        <SampleTokenMeter spent={step.spent} compact />
        <div className="home-walkthrough-actions">
          {active === sampleSteps.length - 1 ? (
            <Link href="/assessments">
              Try an assessment <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ) : (
            <button type="button" onClick={() => select(active + 1, true)}>
              Next <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

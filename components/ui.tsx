"use client";
import {
  CheckCircle2,
  CircleAlert,
  Code2,
  Fingerprint,
  FlaskConical,
  Gauge,
  GitBranch,
  LayoutGrid,
  Layers3,
  ListChecks,
  Settings2,
  Sparkles,
  Timer,
  Zap,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import {
  type Challenge,
  type Score,
  type Turn,
  format,
  languageName,
} from "./types";

export function Brand({ small = false }: { small?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Layers3 size={small ? 16 : 20} strokeWidth={2.3} />
      </span>
      {!small && (
        <span>
          ProofLoop<span className="brand-period">.</span>
        </span>
      )}
    </div>
  );
}
export function Pill({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={"pill " + tone}>{children}</span>;
}
export function ErrorBox({ error }: { error?: string }) {
  return error ? (
    <div role="alert" className="error">
      <CircleAlert size={16} />
      {error}
    </div>
  ) : null;
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const dialog = useRef<HTMLElement>(null);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialog.current
      ?.querySelector<HTMLElement>("input, select, textarea, button")
      ?.focus();
    function handle(event: KeyboardEvent) {
      if (event.key === "Escape") closeRef.current();
      if (event.key !== "Tab" || !dialog.current) return;
      const focusable = [
        ...dialog.current.querySelectorAll<HTMLElement>(
          "a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex='0']",
        ),
      ];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handle);
    return () => {
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="overlay"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <section
        className="dialog"
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          className="icon-btn modal-close"
          aria-label="Close dialog"
          onClick={close}
        >
          ×
        </button>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}
export function TimelineArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="art-grid" />
      <div className="art-orbit orbit-one" />
      <div className="art-orbit orbit-two" />
      <div className="art-chip art-a">
        <Sparkles size={21} />
        <span>
          <b>Prompt</b>
          <i />
        </span>
      </div>
      <div className="art-chip art-b">
        <Code2 size={21} />
        <span>
          <b>Revision</b>
          <i />
        </span>
      </div>
      <div className="art-chip art-c">
        <CheckCircle2 size={21} />
        <span>
          <b>Verified</b>
          <i />
        </span>
      </div>
      <div className="art-dot" />
      <div className="art-dot art-dot-two" />
    </div>
  );
}
export function ChallengeCard({
  challenge,
  onClick,
}: {
  challenge: Challenge;
  onClick: () => void;
}) {
  return (
    <button className="challenge-card" onClick={onClick}>
      <div className="challenge-top">
        <span className="soft-icon">
          <Code2 size={20} />
        </span>
        <Pill tone="green">
          <span className="dot" /> Published
        </Pill>
      </div>
      <h3>{challenge.title}</h3>
      <p>{challenge.description}</p>
      <div className="challenge-meta">
        <span>
          <Timer size={15} />
          {challenge.minutes} min
        </span>
        <span>
          <Zap size={15} />
          {format(challenge.budget)} tokens
        </span>
        <span>
          <Code2 size={15} />
          {languageName(challenge.language)}
        </span>
      </div>
    </button>
  );
}
export function Home({
  challenges,
  open,
  navigate,
}: {
  challenges: Challenge[];
  open: (c: Challenge) => void;
  navigate: (page: string) => void;
}) {
  const lead = challenges[0];
  return (
    <>
      <div className="page-heading">
        <div className="eyebrow">
          <span className="dot" /> ASSESSMENT STUDIO
        </div>
        <h1>Workspace overview</h1>
        <p>
          Configure challenges, run assessments, and review the work behind
          every score.
        </p>
      </div>
      <section className="hero">
        <div className="hero-body">
          <span className="hero-tag">
            <Sparkles size={14} /> AI-ASSISTED CODING
          </span>
          <h2>
            See how candidates
            <br /> work with AI.
          </h2>
          <p>
            Follow each prompt, revision, and test result. Give candidates a
            live token budget and see how they use it.
          </p>
          <button
            className="btn mint"
            onClick={() => (lead ? open(lead) : navigate("admin"))}
          >
            {lead ? "Open assessment" : "Configure assessment"}
          </button>
        </div>
        <TimelineArt />
      </section>
      <div className="overview-stats">
        <div>
          <span className="soft-icon">
            <LayoutGrid size={18} />
          </span>
          <div>
            <strong>{challenges.length}</strong>
            <small>
              Published {challenges.length === 1 ? "challenge" : "challenges"}
            </small>
          </div>
        </div>
        <div>
          <span className="soft-icon">
            <GitBranch size={18} />
          </span>
          <div>
            <strong>2</strong>
            <small>Assessment phases</small>
          </div>
        </div>
        <div>
          <span className="soft-icon">
            <ListChecks size={18} />
          </span>
          <div>
            <strong>100</strong>
            <small>Points per assessment</small>
          </div>
        </div>
      </div>
      <div className="home-grid">
        <section>
          <div className="section-heading">
            <div>
              <h2>Published challenges</h2>
              <p>Start a timed candidate session.</p>
            </div>
          </div>
          <div className="challenge-list">
            {challenges.length ? (
              challenges.map((c) => (
                <ChallengeCard
                  key={c.id}
                  challenge={c}
                  onClick={() => open(c)}
                />
              ))
            ) : (
              <p className="empty">Published challenges will appear here.</p>
            )}
          </div>
        </section>
        <section>
          <div className="section-heading">
            <div>
              <h2>Assessment flow</h2>
              <p>What each candidate works through.</p>
            </div>
          </div>
          <div className="flow-card">
            {[
              {
                icon: Sparkles,
                name: "Guide the assistant",
                sub: "Prompt, inspect the proposal, and run tests.",
              },
              {
                icon: FlaskConical,
                name: "Repair a regression",
                sub: "Reproduce and fix a controlled bug independently.",
              },
              {
                icon: Fingerprint,
                name: "Review the evidence",
                sub: "Trace points to prompts, revisions, and test runs.",
              },
            ].map((step) => (
              <div className="flow-step" key={step.name}>
                <span className="soft-icon">
                  <step.icon size={17} />
                </span>
                <div>
                  <strong>{step.name}</strong>
                  <small>{step.sub}</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
export function ScoreTiles({ score }: { score: Score }) {
  const categories = [
    ["Prompt quality", score.quality, 40],
    ["Prompt improvement", score.improvement, 10],
    ["Build tests", score.build, 30],
    ["Debug tests", score.debug, 20],
  ] as const;
  return (
    <div className="score-tiles">
      {categories.map(([label, points, max]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>
            {format(points)} <small>/ {max}</small>
          </strong>
          <div className="progress">
            <i style={{ width: (points * 100) / max + "%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}
export function TokenCard({
  used,
  budget,
  turns,
  hint,
  estimate,
  settings,
}: {
  used: number;
  budget: number;
  turns: Turn[];
  hint?: string;
  estimate?: number;
  settings: () => void;
}) {
  const ratio = Math.min(100, (100 * used) / budget);
  const warned =
    ratio >= 75 ||
    (estimate !== undefined && estimate >= 0.25 * (budget - used));
  let running = 0;
  const progress = turns.map(
    (t) => (running += t.usage.input + t.usage.output),
  );
  return (
    <section className="token-card">
      <div className="token-title">
        <span>
          <Gauge size={16} /> AI token budget
        </span>
        <button
          className="icon-btn"
          aria-label="Provider settings"
          onClick={settings}
        >
          <Settings2 size={15} />
        </button>
      </div>
      <div className="token-count">
        <strong>{format(Math.max(0, budget - used))}</strong>
        <span> tokens remaining</span>
      </div>
      <div
        className={"progress " + (warned ? "warning" : "")}
        role="progressbar"
        aria-label="Token usage"
        aria-valuenow={Math.round(ratio)}
      >
        <i style={{ width: ratio + "%" }} />
      </div>
      <div className="token-caption">
        <span>{format(used)} used</span>
        <span>{format(budget)} budget</span>
      </div>
      {progress.length > 0 && (
        <div className="trend">
          <span>Usage trend</span>
          <div className="trend-bars" aria-label="Cumulative usage by request">
            {progress.slice(-16).map((value, i) => (
              <i
                key={i}
                style={{
                  height:
                    Math.max(15, (value * 100) / (progress.at(-1) || 1)) + "%",
                }}
                title={format(value) + " tokens"}
              />
            ))}
          </div>
        </div>
      )}
      {warned && (
        <div className="warning-text">
          <CircleAlert size={14} />
          {ratio >= 75
            ? "Less than 25% of your budget remains."
            : "This draft uses a large share of your remaining budget."}
        </div>
      )}
      {hint && (
        <div className="hint">
          <Zap size={14} />
          <span>{hint}</span>
        </div>
      )}
    </section>
  );
}

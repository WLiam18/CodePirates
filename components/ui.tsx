"use client";
import {
  CheckCircle2,
  CircleAlert,
  Code2,
  Gauge,
  Layers3,
  Settings2,
  Timer,
  Zap,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import {
  type Challenge,
  type Score,
  type TokenMetrics,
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
      {!small && <span>ProofLoop</span>}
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
          <CheckCircle2 size={13} /> Published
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
  loading,
  failed,
  legacy = false,
}: {
  challenges: Challenge[];
  open: (c: Challenge) => void;
  navigate: (page: string) => void;
  loading: boolean;
  failed: boolean;
  legacy?: boolean;
}) {
  const lead = challenges[0];
  return (
    <article className="challenge-register">
      <header className="page-heading headings-row">
        <div>
          <h1>
            {legacy ? "Assessment workbench" : "Practice a coding assessment"}
          </h1>
          <p>
            Work through a timed challenge with AI, tests, and a debugging
            round.
          </p>
        </div>
        <button
          className="btn primary"
          disabled={loading}
          onClick={() => (lead ? open(lead) : navigate("admin"))}
        >
          {lead ? "Open assessment" : "Configure assessment"}
        </button>
      </header>
      <div className="register-layout">
        <section aria-labelledby="published-challenges">
          <div className="register-heading">
            <h2 id="published-challenges">Published challenges</h2>
            {!loading && !failed && <span>{challenges.length} published</span>}
          </div>
          {loading ? (
            <div className="register-loading" role="status">
              Loading challenges…
            </div>
          ) : failed ? (
            <p className="empty">The challenge list is unavailable.</p>
          ) : challenges.length ? (
            <div className="table-wrap">
              <table className="register-table">
                <thead>
                  <tr>
                    <th scope="col">Challenge</th>
                    <th scope="col">Runtime</th>
                    <th scope="col">Time</th>
                    <th scope="col">AI budget</th>
                  </tr>
                </thead>
                <tbody>
                  {challenges.map((challenge) => (
                    <tr key={challenge.id}>
                      <td>
                        <button
                          className="candidate-link"
                          onClick={() => open(challenge)}
                        >
                          {challenge.title}
                        </button>
                        <small className="register-description">
                          {challenge.description}
                        </small>
                      </td>
                      <td>{languageName(challenge.language)}</td>
                      <td className="numeric">{challenge.minutes} min</td>
                      <td className="numeric">
                        {format(challenge.budget)} tokens
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">
              Publish a challenge from Challenge setup to make it available
              here.
            </p>
          )}
        </section>
        <aside
          className="assessment-reference"
          aria-labelledby="reference-title"
        >
          <h2 id="reference-title">Assessment flow</h2>
          <dl className="phase-list">
            <div>
              <dt>Build</dt>
              <dd>Inspect AI proposals and run tests before submitting.</dd>
            </div>
            <div>
              <dt>Debug</dt>
              <dd>
                Explain an injected regression to the assistant, then verify the
                repair.
              </dd>
            </div>
          </dl>
          <h3>Scoring</h3>
          <dl className="score-key">
            <div>
              <dt>Prompt quality</dt>
              <dd>40</dd>
            </div>
            <div>
              <dt>Prompt improvement</dt>
              <dd>10</dd>
            </div>
            <div>
              <dt>Build tests</dt>
              <dd>30</dd>
            </div>
            <div>
              <dt>Debug tests</dt>
              <dd>20</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>100</dd>
            </div>
          </dl>
        </aside>
      </div>
    </article>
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
  metrics,
  hint,
  estimate,
  canSend,
  settings,
}: {
  used: number;
  budget: number;
  turns: Turn[];
  metrics?: TokenMetrics;
  hint?: string;
  estimate?: number;
  canSend?: boolean;
  settings: () => void;
}) {
  const ratio = Math.min(100, (100 * used) / budget);
  const warned =
    canSend === false ||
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
        <span>{format(used)} provider tokens used</span>
        <span>{format(budget)} budget</span>
      </div>
      {metrics && used > 0 && (
        <dl className="token-breakdown">
          <div>
            <dt>Full-history usage (est.)</dt>
            <dd>{format(metrics.estimated_full_history_total)}</dd>
          </div>
          <div>
            <dt>Input avoided (est.)</dt>
            <dd>{format(metrics.estimated_saved)}</dd>
          </div>
          <div>
            <dt>Cached input (included)</dt>
            <dd>{format(metrics.cache_hits)}</dd>
          </div>
        </dl>
      )}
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
          {used > budget
            ? `Usage exceeded the budget by ${format(used - budget)} tokens. Continue in the editor.`
            : canSend === false
              ? "This request leaves too little room for a reply. Shorten it or continue in the editor."
              : ratio >= 75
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

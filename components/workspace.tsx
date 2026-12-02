"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { loader, type Monaco, type OnMount } from "@monaco-editor/react";
import {
  Bot,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  Code2,
  FileCode2,
  GitBranch,
  LockKeyhole,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import {
  type Credentials,
  type Estimate,
  type Revision,
  type Session,
  type TestCase,
  type Turn,
  format,
  json,
  languageName,
  request,
  requestWhenReady,
  RequestError,
  stageName,
  time,
} from "./types";
import { ErrorBox, Modal, Pill, ScoreTiles, TokenCard } from "./ui";
import { DoodleLoading } from "./doodle-loading";

loader.config({ paths: { vs: "/monaco/vs" } });
const Editor = dynamic(
  () => import("@monaco-editor/react").then((m) => m.Editor),
  {
    ssr: false,
    loading: () => (
      <div className="editor-loading">
        <DoodleLoading label="Loading editor…" />
      </div>
    ),
  },
);
const DiffEditor = dynamic(
  () => import("@monaco-editor/react").then((m) => m.DiffEditor),
  {
    ssr: false,
    loading: () => (
      <div className="editor-loading">
        <DoodleLoading label="Loading changes…" />
      </div>
    ),
  },
);

function defineEditorTheme(monaco: Monaco) {
  monaco.editor.defineTheme("proofloop", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "5338AE" },
      { token: "string", foreground: "2A634F" },
      { token: "comment", foreground: "686178", fontStyle: "italic" },
      { token: "number", foreground: "924130" },
    ],
    colors: {
      "editor.background": "#FFFFFF70",
      "editorGutter.background": "#FFFFFF70",
      "editor.foreground": "#252438",
      "editor.lineHighlightBackground": "#F2EEFA",
      "editorLineNumber.foreground": "#706880",
      "editorLineNumber.activeForeground": "#4334A6",
      "editor.selectionBackground": "#E3D9FE",
      "editorCursor.foreground": "#403ACB",
    },
  });
}
const instructions =
  "Describe the change you want, or attach a failing test for targeted help.";

function TestRows({
  rows,
  attach,
  selected,
}: {
  rows: TestCase[];
  attach?: (id: string) => void;
  selected?: string;
}) {
  return (
    <div className="test-list">
      {rows.map((row) => (
        <details className="test" key={row.id}>
          <summary>
            <span
              className={
                row.passed === undefined
                  ? "test-symbol"
                  : row.passed
                    ? "test-symbol pass"
                    : "test-symbol fail"
              }
            >
              {row.passed === undefined ? (
                <Terminal size={13} />
              ) : row.passed ? (
                <Check size={14} />
              ) : (
                <CircleAlert size={14} />
              )}
            </span>
            {row.name}
            <ChevronDown className="test-arrow" size={14} />
          </summary>
          <div className="test-detail">
            <code>Input {json(row.args)}</code>
            <code>Expected {json(row.expected)}</code>
            {row.passed !== undefined && <code>Actual {json(row.actual)}</code>}
            {row.error && <p>{row.error}</p>}
            {!row.passed && row.passed !== undefined && attach && (
              <button
                className="btn secondary tiny"
                onClick={() => attach(row.id)}
              >
                {selected === row.id ? "Attached" : "Attach to prompt"}
              </button>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

export function Workspace({
  incoming,
  credentials,
  update,
  provider,
}: {
  incoming: Session;
  credentials: Credentials;
  update: (s: Session) => void;
  provider: () => void;
}) {
  const [session, setSession] = useState(incoming);
  const [code, setCode] = useState(incoming.code);
  const [adapter, setAdapter] = useState(incoming.adapter);
  const [file, setFile] = useState(
    incoming.stage === "debug" ? "adapter" : "solution",
  );
  const [leftTab, setLeftTab] = useState("Brief");
  const [draft, setDraft] = useState("");
  const [attached, setAttached] = useState("");
  const [estimate, setEstimate] = useState<Estimate>();
  const [proposal, setProposal] = useState<Turn>();
  const [snapshot, setSnapshot] = useState<Revision>();
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState("Saved");
  const [error, setError] = useState(incoming.submission?.error || "");
  const [promptError, setPromptError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [clock, setClock] = useState(Date.now);
  const [clockOffset, setClockOffset] = useState(() =>
    incoming.server_now ? incoming.server_now * 1000 - Date.now() : 0,
  );
  const [pasteNotice, setPasteNotice] = useState<"code" | "prompt">();
  const queue = useRef(Promise.resolve());
  const actionInFlight = useRef(false);
  const awaitingPrompt = useRef<string | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const chatBottom = useRef<HTMLDivElement>(null);
  const sid = "/sessions/" + credentials.id;
  const access = credentials.access;
  const active = session.stage === "build" || session.stage === "debug";
  const latest = session.published_runs.at(-1);
  const seconds = Math.max(
    0,
    Math.ceil((session.deadline * 1000 - clock - clockOffset) / 1000),
  );
  const timer =
    String(Math.floor(seconds / 60)).padStart(2, "0") +
    ":" +
    String(seconds % 60).padStart(2, "0");

  const timedOut = seconds <= 0;
  const receive = useCallback(
    (next: Session) => {
      if (next.stage !== session.stage && next.stage === "debug") {
        setFile("adapter");
        setAttached("");
        setProposal(undefined);
      }
      setSession(next);
      setCode(next.code);
      setAdapter(next.adapter);
      if (
        awaitingPrompt.current &&
        next.turns.some((turn) => turn.request_id === awaitingPrompt.current)
      ) {
        setDraft("");
        setAttached("");
        setPromptError("");
        awaitingPrompt.current = null;
      }
      setSaved("Saved");
      const now = Date.now();
      if (next.server_now) setClockOffset(next.server_now * 1000 - now);
      setClock(now);
      update(next);
    },
    [session.stage, update],
  );

  useEffect(() => {
    const id = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!active || (!session.busy && !timedOut) || busy) return;
    const controller = new AbortController();
    let timer: number;

    async function poll() {
      try {
        const next = await request<Session>(sid, {
          access,
          signal: controller.signal,
        });
        if (controller.signal.aborted || actionInFlight.current) return;
        receive(next);
        if (
          next.submission?.state === "failed" &&
          session.submission?.state === "working"
        ) {
          setError(
            next.submission.error ||
              "Evaluation interrupted. Try submitting again.",
          );
        }
        if (next.busy) timer = window.setTimeout(poll, 1600);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (
          failure instanceof RequestError &&
          [401, 403, 404].includes(failure.status ?? 0)
        ) {
          setError(failure.message);
          return;
        }
        setSaved("Reconnecting…");
        timer = window.setTimeout(
          poll,
          failure instanceof RequestError && failure.retryAfter
            ? failure.retryAfter * 1000
            : 2200,
        );
      }
    }

    timer = window.setTimeout(poll, session.busy ? 1000 : 100);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    access,
    active,
    busy,
    receive,
    session.busy,
    session.submission?.state,
    sid,
    timedOut,
  ]);

  useEffect(() => {
    if (
      !active ||
      busy ||
      session.busy ||
      timedOut ||
      (session.code === code && session.adapter === adapter)
    )
      return;
    const id = window.setTimeout(() => {
      if (actionInFlight.current) return;
      setSaved("Saving…");
      queue.current = queue.current
        .catch(() => {})
        .then(async () => {
          await request(sid + "/draft", {
            access,
            method: "PUT",
            data: { code, adapter, stage: session.stage },
            signal: AbortSignal.timeout(12000),
          });
          setSession((previous) => ({ ...previous, code, adapter }));
          setSaved("Saved");
        })
        .catch(() => setSaved("Save pending"));
    }, 900);
    return () => window.clearTimeout(id);
  }, [
    code,
    adapter,
    session.code,
    session.adapter,
    session.stage,
    session.busy,
    busy,
    active,
    sid,
    access,
    timedOut,
  ]);

  useEffect(() => {
    setEstimate(undefined);
    if (!draft.trim() || !active) return;
    let current = true;
    const pending = window.setTimeout(() => {
      request<Estimate>(sid + "/estimate", {
        access,
        method: "POST",
        data: { prompt: draft, evidence_id: attached || null, code, adapter },
      })
        .then((quote) => {
          if (current) setEstimate(quote);
        })
        .catch(() => {});
    }, 450);
    return () => {
      current = false;
      window.clearTimeout(pending);
    };
  }, [
    draft,
    attached,
    sid,
    access,
    active,
    session.stage,
    code,
    adapter,
    session.used,
  ]);

  const integrity = useCallback(
    (type: "Tab switched" | "Paste blocked") => {
      if (!active) return;
      request(sid + "/integrity", {
        access,
        method: "POST",
        data: { type },
      }).catch(() => {});
    },
    [access, active, sid],
  );

  const blockPaste = useCallback(
    (field: "code" | "prompt") => {
      setPasteNotice(field);
      integrity("Paste blocked");
    },
    [integrity],
  );

  useEffect(() => {
    const root = workspace.current;
    if (!root || !active) return;
    const visibility = () => {
      if (document.hidden) integrity("Tab switched");
    };
    function intercept(event: Event) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const field = target.closest(".protected-editor")
        ? "code"
        : target.closest(".composer textarea")
          ? "prompt"
          : null;
      if (!field) return;
      if (
        event.type === "beforeinput" &&
        !/^(?:insertFromPaste|insertFromDrop)/.test(
          (event as InputEvent).inputType,
        )
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      blockPaste(field);
    }
    const events = ["paste", "drop", "beforeinput"];
    events.forEach((event) => root.addEventListener(event, intercept, true));
    document.addEventListener("visibilitychange", visibility);
    return () => {
      events.forEach((event) =>
        root.removeEventListener(event, intercept, true),
      );
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [active, blockPaste, integrity]);

  const mountEditor: OnMount = (editor, monaco) => {
    const block = () => blockPaste("code");
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, block);
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyV,
      block,
    );
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, block);
    editor.onDidPaste(() => {
      editor.trigger("integrity", "undo", null);
      block();
    });
  };

  useEffect(() => {
    chatBottom.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [session.turns.length]);

  async function act(label: string, path: string, data?: unknown) {
    if (actionInFlight.current || disabled) return;
    actionInFlight.current = true;
    const submissionId = path.startsWith("/submit")
      ? crypto.randomUUID()
      : null;
    if (path === "/prompt")
      awaitingPrompt.current = (data as { request_id: string }).request_id;
    setError("");
    if (path === "/prompt") setPromptError("");
    setBusy(label);
    try {
      await queue.current;
      if (
        !submissionId &&
        (code !== session.code || adapter !== session.adapter)
      ) {
        await requestWhenReady(sid + "/draft", {
          access,
          method: "PUT",
          data: { code, adapter, stage: session.stage },
        });
      }
      const result = await requestWhenReady<Session>(sid + path, {
        access,
        method: "POST",
        data: submissionId
          ? { code, adapter, stage: session.stage, request_id: submissionId }
          : data,
        groq:
          path === "/prompt"
            ? sessionStorage.getItem("proofloop-groq") || undefined
            : undefined,
      });
      receive(result);
      if (submissionId && result.submission?.state === "failed")
        setError(result.submission.error || "");
      if (path === "/prompt") {
        setDraft("");
        setAttached("");
      }
      if (path.startsWith("/apply")) setProposal(undefined);
    } catch (failure) {
      const problem = failure as Error;
      const mayHaveReachedServer =
        !(failure instanceof RequestError) ||
        failure.status === 409 ||
        (failure.status ?? 0) >= 500;
      const current = mayHaveReachedServer
        ? await request<Session>(sid, { access }).catch(() => null)
        : null;
      const matchedSubmission = Boolean(
        submissionId && current?.submission?.id === submissionId,
      );
      const promptId = path === "/prompt" ? awaitingPrompt.current : null;
      const matchedPrompt = Boolean(
        promptId && current?.turns.some((turn) => turn.request_id === promptId),
      );
      if (
        current &&
        (current.busy ||
          current.stage !== session.stage ||
          matchedSubmission ||
          matchedPrompt)
      ) {
        receive(current);
      }
      if (matchedPrompt) {
        setDraft("");
        setAttached("");
      } else if (
        matchedSubmission ||
        (submissionId && current && current.stage !== session.stage)
      ) {
        setError(current?.submission?.error || "");
      } else if (path === "/prompt") {
        setPromptError(problem.message);
      } else {
        setError(problem.message);
      }
    } finally {
      actionInFlight.current = false;
      setBusy("");
    }
  }

  function send() {
    if (!disabled && draft.trim() && estimate?.budget?.can_send !== false)
      void act("Generating proposal…", "/prompt", {
        prompt: draft,
        evidence_id: attached || null,
        request_id: crypto.randomUUID(),
      });
  }

  const disabled = !!busy || session.busy || !active || timedOut;
  const runningLabel =
    busy ||
    (session.submission?.state === "working"
      ? "Submission received. Evaluating your revision…"
      : session.busy
        ? "Waiting for the assessment to finish…"
        : "");
  const debug = session.stage === "debug";
  const ext = session.challenge.language === "javascript" ? "js" : "py";
  const allPassed = latest && latest.counts.passed === latest.counts.total;

  return (
    <div className="assessment" ref={workspace}>
      <header className="assessment-heading">
        <div className="assessment-identity">
          <h1>{session.challenge.title}</h1>
          <p className="assessment-meta">
            {session.candidate}, {languageName(session.challenge.language)}
            <span>Challenge v{session.challenge.version}</span>
          </p>
        </div>
        <div className="assessment-status">
          <Pill
            tone={debug ? "amber" : session.stage === "complete" ? "green" : ""}
          >
            {stageName(session.stage)}
          </Pill>
          <div className="assessment-test-state" role="status">
            {latest ? (
              <a
                className={allPassed ? "all-passed" : "has-failures"}
                href="#assessment-test-results"
                aria-label={
                  "View latest test results. " +
                  latest.counts.passed +
                  " of " +
                  latest.counts.total +
                  " passed."
                }
              >
                {allPassed ? <Check size={15} /> : <CircleAlert size={15} />}
                {latest.counts.passed}/{latest.counts.total} passed
              </a>
            ) : (
              <span>
                <Terminal size={15} /> Tests not run
              </span>
            )}
          </div>
        </div>
        <div className="session-controls">
          <div
            className={"timer " + (seconds < 120 && active ? "low" : "")}
            role="timer"
            aria-label={active ? "Time remaining" : "Assessment ended"}
          >
            <Clock3 size={16} />
            {active ? timer : "Ended"}
          </div>
          {active && (
            <button
              type="button"
              className="studio-btn quiet finish-assessment"
              aria-label="Finish assessment"
              disabled={disabled}
              onClick={() => setConfirm(true)}
            >
              <Image
                src="/doodles/finish.webp"
                width={26}
                height={20}
                alt=""
                unoptimized
              />
              <span className="finish-label">Finish assessment</span>
              <span className="finish-label-short" aria-hidden="true">
                Finish
              </span>
            </button>
          )}
        </div>
      </header>
      <ErrorBox error={error} />
      {session.stage === "debug" && (
        <div className="phase-banner">
          <GitBranch size={20} />
          <div>
            <strong>A regression has been introduced.</strong>
            <span>
              Review the failing case, explain the mismatch to the assistant,
              and test the adapter repair. The passing solution is read-only.
            </span>
          </div>
        </div>
      )}
      {!active && (
        <div className="completion">
          <h2>
            {session.stage === "expired"
              ? "Time is up"
              : "Assessment submitted"}
          </h2>
          <p>
            Current score <strong>{format(session.score.total)} / 100</strong>
          </p>
          <ScoreTiles score={session.score} />
        </div>
      )}
      <div className="workspace-grid">
        <section className="panel left-panel">
          <div className="panel-tabs">
            {["Brief", "History"].map((tab) => (
              <button
                key={tab}
                className={leftTab === tab ? "selected" : ""}
                onClick={() => setLeftTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="panel-content">
            {leftTab === "Brief" ? (
              <>
                <h2>{session.challenge.title}</h2>
                <p>{session.challenge.description}</p>
                <h3>Public tests</h3>
                <TestRows rows={session.challenge.cases} />
                <div className="muted-note">
                  <LockKeyhole size={14} />
                  {session.challenge.hidden_count} hidden tests run on
                  submission.
                </div>
              </>
            ) : (
              <>
                <h2>Revision history</h2>
                <p>Select a saved revision to see its changes.</p>
                <div className="history-list">
                  {[...session.revisions].reverse().map((r) => (
                    <button onClick={() => setSnapshot(r)} key={r.id}>
                      <GitBranch size={16} />
                      <span>
                        {r.source}
                        <small>
                          {r.id.slice(0, 7)} / {time(r.at)}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
        <section className="panel code-panel">
          <div className="panel-tabs editor-tabs">
            <button
              className={file === "solution" ? "selected" : ""}
              onClick={() => setFile("solution")}
            >
              <FileCode2 size={15} /> solution.{ext}
            </button>
            {session.stage !== "build" && (
              <button
                className={file === "adapter" ? "selected" : ""}
                onClick={() => setFile("adapter")}
              >
                <FileCode2 size={15} /> adapter.{ext}
              </button>
            )}
            <small>{saved}</small>
          </div>
          <div className="protected-editor">
            <Editor
              loading={<DoodleLoading label="Loading editor…" />}
              height="350px"
              theme="proofloop"
              beforeMount={defineEditorTheme}
              onMount={mountEditor}
              language={session.challenge.language}
              path={sid + "/" + file + "." + ext}
              value={file === "adapter" ? adapter : code}
              onChange={(value) => {
                (file === "adapter" ? setAdapter : setCode)(value || "");
              }}
              options={{
                readOnly: disabled || (debug && file === "solution"),
                editContext: false,
                contextmenu: false,
                dragAndDrop: false,
                dropIntoEditor: { enabled: false },
                pasteAs: { enabled: false },
                minimap: { enabled: false },
                fontSize: 14,
                padding: { top: 15 },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: session.challenge.language === "python" ? 4 : 2,
                ariaLabel: "Assessment code editor",
              }}
            />
          </div>
          {active && (
            <p className="assessment-paste-note" role="status">
              {pasteNotice === "code"
                ? "Paste blocked. Type edits or apply an AI proposal."
                : "Paste disabled"}
            </p>
          )}
          <div className="editor-actions">
            <span>
              <Terminal size={16} /> Test results
            </span>
            <div>
              <button
                className="btn secondary small"
                disabled={disabled}
                onClick={() => act("Running tests…", "/run")}
              >
                <Play size={14} /> Run tests
              </button>
              <button
                className="btn primary small"
                disabled={disabled}
                onClick={() => act("Evaluating submission…", "/submit")}
              >
                {session.stage === "debug"
                  ? "Submit repair"
                  : "Check submission"}
              </button>
            </div>
          </div>
          <div
            id="assessment-test-results"
            className="results"
            aria-live="polite"
          >
            {runningLabel && runningLabel !== "Generating proposal…" && (
              <div className="running">
                <DoodleLoading label={runningLabel} />
              </div>
            )}
            {latest ? (
              <>
                <div className="test-summary">
                  <Pill
                    tone={
                      latest.counts.passed === latest.counts.total
                        ? "green"
                        : "amber"
                    }
                  >
                    {latest.counts.passed}/{latest.counts.total} passed
                  </Pill>
                  <span>
                    {latest.label} / {time(latest.at)}
                  </span>
                </div>
                <TestRows
                  rows={latest.cases}
                  attach={active ? setAttached : undefined}
                  selected={attached}
                />
              </>
            ) : (
              !busy && (
                <p className="empty">
                  Run the public tests to see feedback here.
                </p>
              )
            )}
          </div>
        </section>
        <aside className="assistant-side">
          <TokenCard
            used={session.used}
            budget={session.challenge.budget}
            turns={session.turns}
            hint={estimate?.hint}
            estimate={estimate?.context.compact}
            canSend={estimate?.budget?.can_send}
            settings={provider}
          />
          <section className="panel assistant-panel">
            <div className="assistant-header">
              <span className="soft-icon">
                <Sparkles size={17} />
              </span>
              <div>
                <strong>AI assistant</strong>
                <small>{session.model.replace("openai/", "")} / Groq</small>
              </div>
            </div>
            <div className="chat-log" aria-live="polite">
              {session.turns.length ? (
                session.turns.map((t) => (
                  <div className="chat-turn" key={t.id}>
                    <div className="chat-user">{t.prompt}</div>
                    {t.stage === "debug" && (
                      <small className="chat-context-label">
                        Debug prompt
                        {t.evidence[0] ? " · " + t.evidence[0].name : ""}
                      </small>
                    )}
                    <div className="chat-message">
                      <Bot size={16} />
                      <p>{t.message}</p>
                    </div>
                    {t.code && (
                      <button
                        className="btn secondary tiny"
                        onClick={() => setProposal(t)}
                      >
                        <Code2 size={14} />{" "}
                        {t.stage === "debug"
                          ? "Review adapter repair"
                          : "Review proposal"}
                      </button>
                    )}
                    <details className="receipt">
                      <summary>
                        <Zap size={13} />
                        {format(t.usage.input + t.usage.output)} tokens used
                      </summary>
                      <div>
                        {format(t.usage.input)} input · {format(t.usage.output)}{" "}
                        output
                      </div>
                    </details>
                  </div>
                ))
              ) : (
                <div className="assistant-empty">
                  <Sparkles size={23} />
                  <strong>What should we build?</strong>
                  <p>{instructions}</p>
                </div>
              )}
              <div ref={chatBottom} />
            </div>
            {active ? (
              <div className="composer">
                {busy === "Generating proposal…" && (
                  <DoodleLoading label="Generating proposal…" />
                )}
                {promptError && (
                  <p className="composer-status composer-error" role="alert">
                    {promptError}{" "}
                    {promptError.includes("Provider settings") && (
                      <button type="button" onClick={provider}>
                        Open provider settings
                      </button>
                    )}
                  </p>
                )}
                {attached && (
                  <button
                    className="attachment"
                    onClick={() => setAttached("")}
                  >
                    Attached:{" "}
                    {latest?.cases.find((c) => c.id === attached)?.name ||
                      attached}{" "}
                    ×
                  </button>
                )}
                <textarea
                  aria-label="Message AI assistant"
                  placeholder={
                    debug
                      ? "Explain the mismatch and request a focused repair…"
                      : "Ask for a change or a test…"
                  }
                  value={draft}
                  readOnly={disabled}
                  maxLength={5000}
                  onChange={(e) => {
                    setPasteNotice(undefined);
                    setDraft(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") send();
                  }}
                />
                {pasteNotice === "prompt" && (
                  <p className="composer-status" role="status">
                    Paste blocked. Type your prompt here.
                  </p>
                )}
                <div>
                  <small>
                    {estimate
                      ? "~" + format(estimate.context.compact) + " input tokens"
                      : "⌘ / Ctrl + Enter"}
                  </small>
                  <button
                    className="icon-btn send"
                    aria-label="Send prompt"
                    disabled={
                      disabled ||
                      !draft.trim() ||
                      estimate?.budget?.can_send === false
                    }
                    onClick={send}
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="assistant-locked">
                <ShieldCheck size={15} /> Session ended
              </div>
            )}
          </section>
        </aside>
      </div>
      {proposal && (
        <Modal
          title={
            proposal.stage === "debug"
              ? "Review adapter repair"
              : "Review AI proposal"
          }
          close={() => setProposal(undefined)}
        >
          <p>{proposal.message}</p>
          <DiffEditor
            loading={<DoodleLoading label="Loading changes…" />}
            height="350px"
            theme="proofloop"
            beforeMount={defineEditorTheme}
            language={session.challenge.language}
            original={proposal.stage === "debug" ? adapter : code}
            modified={proposal.code}
            options={{
              readOnly: true,
              renderSideBySide: false,
              minimap: { enabled: false },
            }}
          />
          <div className="modal-actions">
            <button
              className="btn secondary"
              onClick={() => setProposal(undefined)}
            >
              Close
            </button>
            <button
              className="btn primary"
              disabled={
                disabled ||
                session.stage !== (proposal.stage ?? "build") ||
                session.revisions.at(-1)?.id !== proposal.revision_id ||
                code !== session.code ||
                adapter !== session.adapter
              }
              onClick={() => act("Applying proposal…", "/apply/" + proposal.id)}
            >
              Apply proposal
            </button>
          </div>
          <ErrorBox error={error} />
        </Modal>
      )}
      {snapshot && (
        <Modal
          title={snapshot.source + " / " + snapshot.id.slice(0, 7)}
          close={() => setSnapshot(undefined)}
        >
          <p>
            {time(snapshot.at)} / Saved revision compared with the current file
          </p>
          <DiffEditor
            loading={<DoodleLoading label="Loading changes…" />}
            height="350px"
            theme="proofloop"
            beforeMount={defineEditorTheme}
            language={session.challenge.language}
            original={file === "adapter" ? snapshot.adapter : snapshot.code}
            modified={file === "adapter" ? adapter : code}
            options={{
              readOnly: true,
              renderSideBySide: false,
              minimap: { enabled: false },
            }}
          />
        </Modal>
      )}
      {confirm && (
        <Modal title="Finish assessment?" close={() => setConfirm(false)}>
          <div className="finish-confirmation">
            <Image
              src="/doodles/finish.webp"
              width={105}
              height={80}
              alt=""
              unoptimized
            />
            <p>
              {debug
                ? "We’ll run the final debug tests and save your score. Your submission becomes read-only."
                : "A passing build opens the debug round. If any build test fails, the assessment ends and saves the points earned."}
            </p>
          </div>
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setConfirm(false)}>
              Continue working
            </button>
            <button
              className="btn primary"
              disabled={disabled}
              onClick={() => {
                setConfirm(false);
                act("Evaluating submission…", "/submit?final=true");
              }}
            >
              Evaluate revision
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

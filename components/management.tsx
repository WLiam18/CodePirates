"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardCopy,
  Code2,
  Download,
  FlaskConical,
  GitBranch,
  KeyRound,
  ListChecks,
  LockKeyhole,
  Plus,
  Save,
  Settings2,
} from "lucide-react";
import {
  type Challenge,
  type Evidence,
  type ReportSource,
  type ReviewedSession,
  type Summary,
  format,
  json,
  languageName,
  request,
  requestWhenReady,
  stageName,
  time,
} from "./types";
import { ErrorBox, Modal, Pill, ScoreTiles } from "./ui";
import "./assessment-proctor.css";

export function RoleGate({
  role,
  login,
}: {
  role: string;
  login: (key: string) => Promise<void>;
}) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="gate">
      <span className="soft-icon">
        <LockKeyhole size={22} />
      </span>
      <h1>{role} access</h1>
      <p>Enter the workspace access key to continue.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await login(key);
          } catch (failure) {
            setError((failure as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Access key
          <input
            type="password"
            autoComplete="current-password"
            required
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </label>
        <ErrorBox error={error} />
        <button className="btn primary" disabled={busy}>
          <KeyRound size={16} />
          {busy ? "Checking…" : "Unlock workspace"}
        </button>
      </form>
    </div>
  );
}

type EditorState = {
  challenge: Challenge;
  cases: string;
  rubric: string;
  newId: boolean;
};
function edit(value: Challenge, newId = false): EditorState {
  return {
    challenge: value,
    cases: JSON.stringify(value.cases, null, 2),
    rubric: JSON.stringify(value.rubric, null, 2),
    newId,
  };
}

export function Admin({
  workspace,
  initial,
  changed,
  operator = false,
}: {
  workspace: string;
  initial: Challenge[];
  changed: () => void;
  operator?: boolean;
}) {
  const [records, setRecords] = useState(initial);
  const [selected, setSelected] = useState<EditorState | undefined>(
    initial.length ? edit(initial[0]) : undefined,
  );
  const [tab, setTab] = useState("Settings");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const item = selected?.challenge;
  function patch(field: keyof Challenge, value: unknown) {
    setSelected(
      (previous) =>
        previous && {
          ...previous,
          challenge: { ...previous.challenge, [field]: value },
        },
    );
  }
  function choose(record: EditorState) {
    setSelected(record);
    setTab("Settings");
    setError("");
    setNotice("");
  }
  function create() {
    const template = records[0];
    if (!template) return;
    choose(
      edit(
        {
          ...template,
          id: "",
          title: "",
          description: "",
          published: false,
          version: 1,
        },
        true,
      ),
    );
  }
  async function persist(published: boolean) {
    if (!item || !selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (selected.newId && records.some((record) => record.id === item.id))
        throw new Error("This challenge ID already exists. Choose another ID.");
      const payload = {
        ...item,
        published,
        cases: JSON.parse(selected.cases),
        rubric: JSON.parse(selected.rubric),
      };
      const result = await requestWhenReady<Challenge>(
        (operator ? "/operations/challenges/" : "/admin/challenges/") + encodeURIComponent(item.id),
        { method: "PUT", data: payload, workspace },
      );
      setRecords((previous) =>
        previous.some((r) => r.id === result.id)
          ? previous.map((r) => (r.id === result.id ? result : r))
          : [...previous, result],
      );
      setSelected(edit(result));
      setNotice(
        published ? "Published / version " + result.version : "Draft saved",
      );
      changed();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading headings-row">
        <div>
          {operator ? <h2>Global assessments</h2> : <h1>Workspace challenges</h1>}
          <p>
            {operator
              ? "Publish challenges to ProofLoop’s independent practice library."
              : "Publish challenges for your cohorts, placement drives, and individual invites."}
          </p>
        </div>
        <button className="btn primary" onClick={create}>
          <Plus size={17} /> New challenge
        </button>
      </div>
      <div className="manage-grid">
        <aside className="panel manage-side">
          <h2>Challenge library</h2>
          {records.map((record) => (
            <button
              key={record.id}
              className={item?.id === record.id ? "manage-active" : ""}
              onClick={() => choose(edit(record))}
            >
              <Code2 size={17} />
              <span>
                {record.title}
                <small>
                  {record.published ? "Published" : "Draft"} ·{" "}
                  {languageName(record.language)}
                </small>
              </span>
            </button>
          ))}
        </aside>
        {item && selected && (
          <section className="panel configure">
            <div className="management-head">
              <div>
                <h2>{item.title || "New challenge"}</h2>
                <p>
                  Published versions remain fixed for candidates who have
                  already started.
                </p>
              </div>
              <Pill tone={item.published ? "green" : ""}>
                {item.published ? "Published" : "Draft"}
              </Pill>
            </div>
            <div className="panel-tabs">
              {[
                { text: "Settings", icon: Settings2 },
                { text: "Test cases", icon: FlaskConical },
                { text: "Rubric", icon: ListChecks },
              ].map(({ text, icon: Icon }) => (
                <button
                  key={text}
                  className={tab === text ? "selected" : ""}
                  onClick={() => setTab(text)}
                >
                  <Icon size={15} />
                  {text}
                </button>
              ))}
            </div>
            <div className="form-content">
              {tab === "Settings" && (
                <div className="form-grid">
                  <label>
                    Challenge title
                    <input
                      value={item.title}
                      onChange={(e) => patch("title", e.target.value)}
                      maxLength={90}
                    />
                  </label>
                  <label>
                    Challenge ID
                    <input
                      value={item.id}
                      readOnly={!selected.newId}
                      onChange={(e) =>
                        patch(
                          "id",
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]/g, "-"),
                        )
                      }
                    />
                  </label>
                  <label className="full">
                    Problem statement
                    <textarea
                      rows={4}
                      value={item.description}
                      onChange={(e) => patch("description", e.target.value)}
                    />
                  </label>
                  <label>
                    Language
                    <select
                      value={item.language}
                      onChange={(e) => patch("language", e.target.value)}
                    >
                      <option value="python">Python</option>
                      <option value="javascript">JavaScript</option>
                    </select>
                  </label>
                  <label>
                    Time limit (minutes)
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={item.minutes}
                      onChange={(e) => patch("minutes", Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Token budget
                    <input
                      type="number"
                      min={500}
                      max={100000}
                      value={item.budget}
                      onChange={(e) => patch("budget", Number(e.target.value))}
                    />
                  </label>
                  <label className="full">
                    Starter code
                    <textarea
                      className="mono"
                      rows={5}
                      value={item.starter}
                      onChange={(e) => patch("starter", e.target.value)}
                      spellCheck={false}
                    />
                  </label>
                </div>
              )}
              {tab === "Test cases" && (
                <div className="form-grid">
                  <label className="full">
                    Public and hidden cases (JSON)
                    <textarea
                      className="mono"
                      rows={13}
                      value={selected.cases}
                      onChange={(e) =>
                        setSelected({ ...selected, cases: e.target.value })
                      }
                      spellCheck={false}
                    />
                  </label>
                  <label className="full">
                    Reference solution
                    <textarea
                      className="mono"
                      rows={6}
                      value={item.reference}
                      onChange={(e) => patch("reference", e.target.value)}
                      spellCheck={false}
                    />
                  </label>
                  <label className="full">
                    Injected postprocess function body
                    <textarea
                      className="mono"
                      rows={5}
                      value={item.regression}
                      onChange={(e) => patch("regression", e.target.value)}
                      spellCheck={false}
                    />
                  </label>
                </div>
              )}
              {tab === "Rubric" && (
                <div className="form-grid">
                  <label className="full">
                    Rubric anchors (JSON)
                    <textarea
                      className="mono"
                      rows={17}
                      value={selected.rubric}
                      onChange={(e) =>
                        setSelected({ ...selected, rubric: e.target.value })
                      }
                      spellCheck={false}
                    />
                  </label>
                  <p className="full">
                    Each criterion has an absent, partial, and complete anchor.
                    Category weights are 40, 10, 30, and 20.
                  </p>
                </div>
              )}
              <ErrorBox error={error} />
              {notice && (
                <div className="success">
                  <CheckCircle2 size={16} />
                  {notice}
                </div>
              )}
            </div>
            <div className="management-actions">
              {item.published && (operator || workspace) && (
                <button
                  className="btn secondary small"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        location.origin + "/practice?challenge=" + item.id,
                      );
                      setNotice("Candidate link copied");
                    } catch {
                      setError(
                        "Clipboard unavailable. Candidate link: " +
                          location.origin +
                          "/practice?challenge=" +
                          item.id,
                      );
                    }
                  }}
                >
                  <ClipboardCopy size={15} /> Copy candidate link
                </button>
              )}
              <div>
                <button
                  disabled={busy}
                  className="btn secondary small"
                  onClick={() => persist(false)}
                >
                  <Save size={15} />
                  {item.published ? "Unpublish" : "Save draft"}
                </button>
                <button
                  disabled={busy}
                  className="btn primary small"
                  onClick={() => persist(true)}
                >
                  {busy
                    ? "Saving…"
                    : item.published
                      ? "Publish update"
                      : "Validate and publish"}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

const reportSources: Record<ReportSource, string> = {
  individual: "Individual assessments",
  cohort: "Training cohorts",
  placement: "Placement drives",
  practice: "Practice",
  synthetic: "Synthetic samples",
};

function reportSource(record: Summary): ReportSource {
  return record.report?.source ?? (record.synthetic ? "synthetic" : "practice");
}

function hasFinalScore(record: Summary) {
  return !record.finalizing && !record.evaluation_error &&
    (record.stage === "complete" || record.completion_reason === "time_limit");
}

function IncidentPhoto({ sessionId, incidentId, workspace }: { sessionId: string; incidentId: string; workspace: string }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/v1/evaluation/" + sessionId + "/incidents/" + incidentId + "/image", {
        headers: workspace ? { "X-Workspace-Key": workspace } : {},
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("This incident image is unavailable or has expired.");
      setImage(URL.createObjectURL(await response.blob()));
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <div className="event-body integrity-photo">
      {image
        ? <img src={image} alt="Camera still saved for this incident" width={360} />
        : <button className="btn secondary small" type="button" onClick={load}>View incident image</button>}
      <ErrorBox error={error} />
    </div>
  );
}

export function Evaluate({
  workspace,
  initial,
  driveId,
}: {
  workspace: string;
  initial: Summary[];
  driveId?: string;
}) {
  const query = driveId ? "?drive_id=" + encodeURIComponent(driveId) : "";
  const [records, setRecords] = useState(initial);
  const [detail, setDetail] = useState<ReviewedSession>();
  const [note, setNote] = useState("");
  const [editSaved, setEditSaved] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState<ReportSource>(
    () => initial.some((row) => reportSource(row) === "individual")
      ? "individual"
      : initial[0] ? reportSource(initial[0]) : "individual",
  );
  const [groupId, setGroupId] = useState("");
  const [adjustment, setAdjustment] = useState<Evidence>();
  const [level, setLevel] = useState(0);
  const [reason, setReason] = useState("");
  const sourceRows = driveId ? records : records.filter((row) => reportSource(row) === source);
  const scopedGroups = !driveId && (source === "cohort" || source === "placement");
  const groups = new Map<string, string>();
  if (scopedGroups) {
    for (const { report } of sourceRows) {
      if (report?.group_id && report.group_name)
        groups.set(report.group_id, report.group_name);
    }
  }
  const group = groups.has(groupId) ? groupId : groups.keys().next().value;
  const selected = group
    ? sourceRows.filter((row) => row.report?.group_id === group)
    : sourceRows;
  const complete = selected.filter(hasFinalScore);
  const average = complete.length
    ? complete.reduce((sum, r) => sum + r.score.total, 0) / complete.length
    : 0;
  const usage = selected.length
    ? selected.reduce((sum, r) => sum + r.used, 0) / selected.length
    : 0;

  useEffect(() => {
    const timer = window.setInterval(
      () =>
        request<Summary[]>("/evaluation" + query, { workspace })
          .then(setRecords)
          .catch(() => {}),
      12000,
    );
    return () => window.clearInterval(timer);
  }, [workspace, query]);

  const openId = detail?.id;
  const watchReview = detail && (detail.busy || ["setup", "build", "debug"].includes(detail.stage));
  useEffect(() => {
    if (!openId || !watchReview) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      request<ReviewedSession>("/evaluation/" + openId, {
        workspace, signal: controller.signal,
      }).then((next) => setDetail((current) =>
        current?.id === next.id && (next.session_revision ?? 0) >= (current.session_revision ?? 0)
          ? next : current,
      )).catch(() => {});
    }, 4500);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [openId, watchReview, workspace]);

  async function retryEvaluation() {
    if (!detail || detail.busy) return;
    setError("");
    try {
      const next = await request<ReviewedSession>("/evaluation/" + detail.id + "/retry", { method: "POST", workspace });
      setDetail((current) => current?.id === next.id ? next : current);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  async function load(id: string) {
    setError("");
    try {
      const data = await request<ReviewedSession>("/evaluation/" + id, {
        workspace,
      });
      setDetail(data);
      setNote(data.note || "");
      setEditSaved(false);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  async function download() {
    setError("");
    try {
      const params = new URLSearchParams(query);
      if (!driveId) {
        params.set("source", source);
        if (group) params.set("group_id", group);
      }
      const response = await fetch("/api/v1/evaluation/export.xlsx?" + params, {
        headers: workspace ? { "X-Workspace-Key": workspace } : undefined,
      });
      if (!response.ok) throw new Error("Excel export failed.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "proofloop-scorecards.xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  async function saveNote() {
    if (!detail) return;
    try {
      await request("/evaluation/" + detail.id + "/note", {
        method: "PUT",
        workspace,
        data: { note },
      });
      setEditSaved(true);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  async function adjust() {
    if (!detail || !adjustment) return;
    setError("");
    try {
      const updated = await request<ReviewedSession>(
        "/evaluation/" + detail.id + "/rubric/" + adjustment.id,
        { workspace, method: "PUT", data: { level, reason } },
      );
      setDetail(updated);
      setRecords((previous) =>
        previous.map((row) =>
          row.id === updated.id ? { ...row, score: updated.score } : row,
        ),
      );
      setAdjustment(undefined);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading headings-row">
        <div>
          <h1>{detail ? detail.candidate : "Assessment reviews"}</h1>
          <p>
            {detail
              ? detail.challenge.title + " / " + stageName(detail.stage)
              : "Compare outcomes, token usage, and the evidence behind each score."}
          </p>
        </div>
        <div className="actions">
          {detail && (
            <button
              className="btn secondary"
              onClick={() => setDetail(undefined)}
            >
              Back to scorecards
            </button>
          )}
          <button className="btn primary" onClick={download} disabled={!selected.length}>
            <Download size={16} /> Export Excel
          </button>
        </div>
      </div>
      <ErrorBox error={error} />
      {detail ? (
        <>
          {detail.proctor && (
            <section className="integrity-report">
              <h2>{detail.stage === "disqualified" ? "Assessment disqualified" : "Assessment integrity"}</h2>
              {detail.proctor.reason && <p>{detail.proctor.reason}</p>}
              <p>{detail.proctor.exits} window exits · {detail.proctor.flags}/{detail.proctor.flag_limit} counted flags</p>
              <p>Review browser-reported incidents and any available camera stills in the timeline below.</p>
            </section>
          )}
          {detail.finalizing ? (
            <p className="phase-banner" role="status">Evaluating the saved revision. The scorecard will update when grading finishes.</p>
          ) : detail.evaluation_error ? (
            <div className="phase-banner" role="status">
              <div><strong>Grading needs review</strong><span>{detail.evaluation_error}</span></div>
              <button className="btn secondary small" onClick={retryEvaluation}>Retry grading</button>
            </div>
          ) : detail.completion_reason === "time_limit" ? (
            <p className="phase-banner">Automatically submitted at the time limit{detail.ended_at ? " · " + time(detail.ended_at) : ""}.</p>
          ) : null}
          <div className="review-score">
            <div>
              <span>{detail.stage === "disqualified" ? "Disqualified" : hasFinalScore(detail) ? "Final score" : "Provisional score"}</span>
              <strong>
                {detail.stage === "disqualified" ? "—" : <>{format(detail.score.total)} <small>/ 100</small></>}
              </strong>
            </div>
            <div>
              <span>AI tokens used</span>
              <strong>{format(detail.used)}</strong>
            </div>
            <div>
              <span>Estimated input saved</span>
              <strong>{format(detail.saved)}</strong>
            </div>
            {detail.token_metrics && (
              <div>
                <span>Debug prompts</span>
                <strong>{format(detail.token_metrics.debug_prompts)}</strong>
              </div>
            )}
            <Pill tone={detail.synthetic ? "amber" : "green"}>
              {detail.synthetic ? "Synthetic" : "Live session"}
            </Pill>
          </div>
          {detail.stage !== "disqualified" && <ScoreTiles score={detail.score} />}
          <div className="review-grid">
            <section className="panel review-panel">
              <h2>Rubric evidence</h2>
              <p>Evaluation source: {detail.score.laya}</p>
              {detail.score.rubric.map((row) => (
                <div className="rubric-row" key={row.id}>
                  <div>
                    <strong>{row.label}</strong>
                    <Pill tone={row.review ? "amber" : "green"}>
                      {row.review ? "Review suggested" : row.source}
                    </Pill>
                  </div>
                  <span>
                    {format(row.points)} / {row.maximum} / {row.reason}
                  </span>
                  {row.evidence && <blockquote>{row.evidence}</blockquote>}
                  {row.stage && (
                    <small>
                      {row.stage === "debug" ? "Debug prompt" : "Build prompt"}
                      {row.case_name ? ` · ${row.case_name}` : ""}
                      {row.run_id ? ` · Run ${row.run_id.slice(0, 7)}` : ""}
                    </small>
                  )}
                  {row.confidence !== null && (
                    <small>
                      Laya model confidence {Math.round(row.confidence * 100)}%
                    </small>
                  )}
                  {row.review && row.laya_suggested_points != null && (
                    <small>
                      Laya suggested {format(row.laya_suggested_points)} /{" "}
                      {row.maximum}. {row.review_reason}
                    </small>
                  )}
                  {(detail.stage === "complete" ||
                    detail.stage === "expired") && (
                    <button
                      className="plain-link rubric-adjust"
                      onClick={() => {
                        setLevel(Math.round((row.points / row.maximum) * 2));
                        setReason("");
                        setError("");
                        setAdjustment(row);
                      }}
                    >
                      Adjust rubric
                    </button>
                  )}
                </div>
              ))}
              <label>
                Evaluator notes
                <textarea
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setEditSaved(false);
                  }}
                  maxLength={3000}
                  rows={4}
                />
              </label>
              <button className="btn secondary small" onClick={saveNote}>
                {editSaved ? "Saved" : "Save note"}
              </button>
            </section>
            <section className="panel review-panel">
              <h2>Session timeline</h2>
              {[...detail.events].reverse().map((event, index) => {
                const turn = detail.turns.find((t) => t.id === event.turn_id);
                const run = detail.published_runs.find(
                  (r) => r.id === event.run_id,
                );
                const revision = detail.revisions.find(
                  (r) => r.id === event.revision_id,
                );
                return (
                  <details className="event" key={index}>
                    <summary>
                      <GitBranch size={15} />
                      <strong>{event.type}</strong>
                      <span>{time(event.observed_at ?? event.at)}{event.client_reported ? " · Browser reported" : ""}</span>
                    </summary>
                    {event.incident_id && (
                      <div className="event-body">
                        {event.counted ? "Counted toward the flag limit" : "For evaluator review"}
                        {event.characters && event.milliseconds ? " · " + event.characters + " characters in " + (event.milliseconds / 1000).toFixed(1) + " seconds" : ""}
                      </div>
                    )}
                    {event.incident_id && event.has_image && (
                      <IncidentPhoto sessionId={detail.id} incidentId={event.incident_id} workspace={workspace} />
                    )}
                    {revision && (
                      <div className="event-body">
                        <small>
                          Revision {revision.id.slice(0, 8)} / {revision.source}
                        </small>
                        <pre>
                          {revision.code}
                          {revision.adapter ? "\n" + revision.adapter : ""}
                        </pre>
                      </div>
                    )}
                    {turn && (
                      <div className="event-body">
                        <strong>
                          {turn.stage === "debug"
                            ? "Candidate debug prompt"
                            : "Candidate build prompt"}
                        </strong>
                        <p>{turn.prompt}</p>
                        <p>{turn.message}</p>
                        <small>
                          {format(turn.usage.input + turn.usage.output)} tokens
                          / {format(turn.context.saved)} estimated saved
                        </small>
                      </div>
                    )}
                    {run && (
                      <div className="event-body">
                        {run.counts.passed} / {run.counts.total} tests passed
                      </div>
                    )}
                  </details>
                );
              })}
              {(["build_results", "debug_results"] as const).map((key) =>
                detail[key]?.length ? (
                  <details className="event" key={key}>
                    <summary>
                      <FlaskConical size={15} />
                      <strong>
                        {key === "build_results"
                          ? "Build test breakdown"
                          : "Debug test breakdown"}
                      </strong>
                      {detail.checkpoints[key === "build_results" ? "build" : "debug"] && (
                        <span>Revision {detail.checkpoints[key === "build_results" ? "build" : "debug"]?.slice(0, 8)}</span>
                      )}
                    </summary>
                    {detail[key].map((row) => (
                      <div className="event-body" key={row.id}>
                        {row.passed ? "✓" : "×"} {row.name}
                        {row.hidden ? " / hidden" : ""}
                        {!row.passed && (
                          <dl>
                            <dt>Input</dt><dd><code>{json(row.args)}</code></dd>
                            <dt>Expected</dt><dd><code>{json(row.expected)}</code></dd>
                            <dt>{row.error ? "Error" : "Actual"}</dt>
                            <dd><code>{row.error || json(row.actual)}</code></dd>
                          </dl>
                        )}
                      </div>
                    ))}
                  </details>
                ) : null,
              )}
            </section>
          </div>
        </>
      ) : (
        <>
          {!driveId && (
            <div className="score-report-filters">
              <label>
                Assessment type
                <select value={source} onChange={(event) => {
                  setSource(event.target.value as ReportSource);
                  setGroupId("");
                  setError("");
                }}>
                  {Object.entries(reportSources).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </label>
              {scopedGroups && groups.size > 0 && (
                <label>
                  {source === "cohort" ? "Training cohort" : "Placement drive"}
                  <select value={group} onChange={(event) => setGroupId(event.target.value)}>
                    {[...groups].map(([id, name]) => (
                      <option key={id} value={id}>{name}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
          <div className="overview-stats">
            <div>
              <div>
                <strong>{selected.length}</strong>
                <small>Candidate sessions</small>
              </div>
            </div>
            <div>
              <div>
                <strong>{format(average)}</strong>
                <small>Average completed score</small>
              </div>
            </div>
            <div>
              <div>
                <strong>{format(usage)}</strong>
                <small>Average AI tokens per attempt</small>
              </div>
            </div>
          </div>
          <section className="panel score-list">
            <div className="management-head">
              <div>
                <h2>Candidate scorecards</h2>
                <p>Select a session to inspect its evaluation.</p>
              </div>
            </div>
            {selected.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Status</th>
                      <th>Score</th>
                      <th>AI tokens</th>
                      <th>Estimated saved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <button
                            className="candidate-link"
                            onClick={() => load(r.id)}
                          >
                            {r.candidate}
                          </button>
                          {r.synthetic && <Pill>Synthetic</Pill>}
                          <small>{r.challenge.title}</small>
                          {r.report?.round_name && <small>{r.report.round_name}</small>}
                        </td>
                        <td>
                          <Pill tone={r.stage === "complete" ? "green" : ""}>
                            {r.finalizing ? "Grading" : r.evaluation_error ? "Needs review" : stageName(r.stage)}
                          </Pill>
                        </td>
                        <td>
                          <strong>{format(r.score.total)}</strong> / 100
                        </td>
                        <td>
                          <strong>{format(r.used)}</strong>
                          <small>of {format(r.challenge.budget)}</small>
                        </td>
                        <td>{format(r.saved)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty">Scorecards appear when someone starts an assessment.</p>
            )}
          </section>
          {!!complete.length && (
            <section className="panel comparison">
              <div className="management-head">
                <div>
                  <h2>Score and token usage</h2>
                  <p>Completed sessions on a shared scale.</p>
                </div>
              </div>
              <div className="compare-grid">
                {complete.map((r) => (
                  <div key={r.id}>
                    <button
                      className="candidate-link"
                      onClick={() => load(r.id)}
                    >
                      {r.candidate}
                    </button>
                    <span title={format(r.score.total) + " points"}>
                      <i style={{ width: r.score.total + "%" }} />
                    </span>
                    <span title={format(r.used) + " tokens"}>
                      <i
                        style={{
                          width:
                            Math.min((r.used / r.challenge.budget) * 100, 100) +
                            "%",
                        }}
                      />
                    </span>
                    <small>
                      {format(r.score.total)} pts / {format(r.used)} tokens
                    </small>
                  </div>
                ))}
              </div>
              <p className="legend">
                <span /> Score <span /> Budget used
              </p>
            </section>
          )}
        </>
      )}
      {adjustment && (
        <Modal
          title={"Review " + adjustment.label.toLowerCase()}
          close={() => setAdjustment(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void adjust();
            }}
          >
            <label>
              Rubric level
              <select
                value={level}
                onChange={(e) => setLevel(Number(e.target.value))}
              >
                <option value="0">Absent / 0 points</option>
                <option value="1">
                  Partial / {adjustment.maximum / 2} points
                </option>
                <option value="2">
                  Complete / {adjustment.maximum} points
                </option>
              </select>
            </label>
            <label>
              Reason for the adjustment
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                minLength={5}
                maxLength={500}
                required
                rows={3}
              />
            </label>
            <ErrorBox error={error} />
            <div className="modal-actions">
              <button className="btn primary">Save adjustment</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCopy, Code2, Copy, FlaskConical, ListChecks, Plus, Save, Settings2, Sparkles } from "lucide-react";
import { ChallengeCases } from "./challenge-case-editor";
import { DoodleLoading } from "./doodle-loading";
import { ErrorBox, Pill } from "./ui";
import { languageName, requestWhenReady, type Challenge } from "./types";

type Validation = { build_passed: number; debug_case_count: number };
type Generated = { challenge: Challenge; validation: Validation | null; issue: string | null };
const empty: Challenge = {
  id: "", title: "", description: "", language: "python", minutes: 20, budget: 8000,
  version: 1, published: false, cases: [], hidden_count: 0, starter: "", reference: "", regression: "", rubric: [],
};

export function Admin({ workspace, initial, changed, operator = false }: {
  workspace: string; initial: Challenge[]; changed: () => void; operator?: boolean;
}) {
  const [records, setRecords] = useState(initial);
  const [item, setItem] = useState<Challenge | undefined>(initial[0]);
  const [unsaved, setUnsaved] = useState(false);
  const [tab, setTab] = useState("Settings");
  const [error, setError] = useState("");
  const [issue, setIssue] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const route = operator ? "/operations/challenges" : "/admin/challenges";
  const ready = Boolean(item?.id && item.cases.length >= 2 && item.reference && item.starter && item.regression);

  function choose(challenge: Challenge, fresh = false) {
    setItem(challenge);
    setUnsaved(fresh);
    setTab("Settings");
    setError("");
    setIssue("");
    setNotice("");
  }

  function patch<K extends keyof Challenge>(field: K, value: Challenge[K]) {
    setItem((previous) => previous && { ...previous, [field]: value });
    setError("");
    setNotice("");
  }

  function duplicate() {
    if (!item?.id) return;
    const slug = item.id.slice(0, 45).replace(/-+$/, "");
    choose({ ...item, id: slug + "-" + crypto.randomUUID().slice(0, 8), version: 1,
      title: (item.title + " (copy)").slice(0, 90), published: false }, true);
  }

  const validBrief = Boolean(item && item.title.trim() && item.description.trim().length >= 10
    && item.minutes >= 1 && item.minutes <= 180 && item.budget >= 500 && item.budget <= 100000);

  async function generate() {
    if (!item || !validBrief) return;
    const feedback = issue.slice(0, 500);
    setBusy("Generating and checking your challenge…");
    setError("");
    setNotice("");
    try {
      const draft = await requestWhenReady<Generated>(route + "/generate", {
        method: "POST", workspace, signal: AbortSignal.timeout(145_000),
        data: { title: item.title, description: item.description, language: item.language, minutes: item.minutes, budget: item.budget, feedback },
      });
      setItem({ ...draft.challenge, id: item.id || draft.challenge.id });
      setTab("Test cases");
      setIssue(draft.issue || "");
      setNotice(draft.validation
        ? draft.validation.build_passed + " build cases passed. The injected bug was reproduced."
        : "Draft generated. Review its test cases before publishing.");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function verify() {
    if (!item || !ready) return;
    setBusy("Running the reference and debug checks…");
    setError("");
    setNotice("");
    try {
      const result = await requestWhenReady<Validation>(route + "/validate", {
        method: "POST", workspace, data: item, signal: AbortSignal.timeout(110_000),
      });
      setNotice(result.build_passed + " build cases passed. The injected bug was reproduced.");
      setIssue("");
    } catch (failure) {
      setIssue((failure as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function persist(published: boolean) {
    if (!item || !ready) return;
    setBusy(published ? "Checking and publishing…" : "Saving your draft…");
    setError("");
    setNotice("");
    try {
      if (unsaved && records.some(record => record.id === item.id)) throw new Error("This challenge ID already exists.");
      const result = await requestWhenReady<Challenge>(route + "/" + encodeURIComponent(item.id), {
        method: "PUT", data: { ...item, published }, workspace, signal: AbortSignal.timeout(110_000),
      });
      setRecords(previous => previous.some(record => record.id === result.id)
        ? previous.map(record => record.id === result.id ? result : record)
        : [...previous, result]);
      setItem(result);
      setUnsaved(false);
      setIssue("");
      setNotice(published ? "Published and ready to assign." : "Draft saved.");
      changed();
    } catch (failure) {
      const message = (failure as Error).message;
      setError(message);
      if (published) setIssue(message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <div className="page-heading headings-row">
        <div>
          {operator ? <h2>Global assessments</h2> : <h1>Workspace challenges</h1>}
          <p>{operator ? "Build challenges for ProofLoop’s independent practice library."
            : "Create challenges for individual assessments, training cohorts, and placement drives."}</p>
        </div>
        <button className="btn primary" disabled={!!busy} onClick={() => choose({ ...empty }, true)}>
          <Plus size={17} /> New challenge
        </button>
      </div>
      <div className="manage-grid">
        <aside className="panel manage-side">
          <h2>Challenge library</h2>
          {records.map(record => (
            <button key={record.id} disabled={!!busy} className={item?.id === record.id ? "manage-active" : ""}
              onClick={() => choose(record)}>
              <Code2 size={17} />
              <span>{record.title}<small>{record.published ? "Published" : "Draft"} · {languageName(record.language)}</small></span>
            </button>
          ))}
        </aside>
        {item && (
          <section className="panel configure">
            <div className="management-head">
              <div><h2>{item.title || "New challenge"}</h2>
                <p>{item.id ? "Review the brief and tests before publishing." : "Describe what a candidate should build, including any tricky examples."}</p>
              </div>
              <Pill tone={item.published ? "green" : ""}>{item.published ? "Published" : "Draft"}</Pill>
            </div>
            {item.id && (
              <div className="panel-tabs">
                {[{ name: "Settings", icon: Settings2 }, { name: "Test cases", icon: FlaskConical },
                  { name: "Rubric", icon: ListChecks }].map(({ name, icon: Icon }) => (
                  <button key={name} className={tab === name ? "selected" : ""} disabled={!!busy} onClick={() => setTab(name)}>
                    <Icon size={15} />{name}
                  </button>
                ))}
              </div>
            )}
            <div className="form-content author-form">
              {tab === "Settings" && (
                <>
                  <div className="form-grid">
                    <label className="full">Challenge title<input maxLength={90} value={item.title} readOnly={!!busy}
                      onChange={(event) => patch("title", event.target.value)} placeholder="Order discount calculator" /></label>
                    <label className="full">Problem statement<textarea rows={5} maxLength={5000} value={item.description} readOnly={!!busy}
                      onChange={(event) => patch("description", event.target.value)}
                      placeholder="Calculate the total discount on an order. Orders under ₹1,000 get no discount. Include a case right at ₹1,000." /></label>
                    <label>Language<select value={item.language} disabled={!!busy} onChange={(event) => patch("language", event.target.value)}>
                      <option value="python">Python</option><option value="javascript">JavaScript</option>
                    </select></label>
                    <label>Time limit (minutes)<input type="number" min={1} max={180} value={item.minutes} readOnly={!!busy}
                      onChange={(event) => patch("minutes", Number(event.target.value))} /></label>
                    <label>Token budget<input type="number" min={500} max={100000} value={item.budget} readOnly={!!busy}
                      onChange={(event) => patch("budget", Number(event.target.value))} /></label>
                  </div>
                  {!item.published && (
                    <div className="author-actions">
                      <button type="button" className="btn primary" disabled={!!busy || !validBrief} onClick={generate}>
                        <Sparkles size={16} />{item.id ? "Regenerate draft from brief" : "Generate draft"}
                      </button>
                      <p className="author-caption">{item.id ? "Regenerating replaces the code and test cases in this draft."
                        : "ProofLoop drafts the code, public and hidden tests, and debugging task."}</p>
                    </div>
                  )}
                  {item.id && <details className="author-technical">
                    <summary>Technical details</summary>
                    <div className="form-grid">
                      <label className="full">Challenge ID<input readOnly value={item.id} /></label>
                      {(["starter", "reference", "regression"] as const).map(field => (
                        <label className="full" key={field}>
                          {{ starter: "Starter code", reference: "Reference solution", regression: "Injected bug body" }[field]}
                          <textarea className="mono" rows={5} spellCheck={false} value={item[field]} readOnly={!!busy} onChange={(event) => patch(field, event.target.value)} />
                        </label>
                      ))}
                    </div>
                  </details>}
                </>
              )}
              {tab === "Test cases" && <ChallengeCases key={item.id} cases={item.cases} disabled={!!busy}
                update={(cases) => patch("cases", cases)} />}
              {tab === "Rubric" && (
                <>
                  <p className="author-caption">ProofLoop fills in the standard assessment rubric. Edit any description to fit this challenge.</p>
                  {item.rubric.map((criterion, index) => (
                    <fieldset className="author-rubric" key={criterion.id}>
                      <legend>{criterion.label}</legend>
                      {criterion.anchors.map((anchor, level) => (
                        <label key={level}>{["No credit", "Partial credit", "Full credit"][level]}
                          <textarea rows={2} maxLength={250} value={anchor} readOnly={!!busy} onChange={(event) => patch("rubric", item.rubric.map((row, rowIndex) =>
                            rowIndex === index ? { ...row, anchors: row.anchors.map((previous, i) => i === level ? event.target.value : previous) } : row))} />
                        </label>
                      ))}
                    </fieldset>
                  ))}
                </>
              )}
              <ErrorBox error={error || issue} />
              {notice && <div className="success" role="status"><CheckCircle2 size={16} />{notice}</div>}
              {busy && <DoodleLoading label={busy} />}
            </div>
            {item.id && <div className="management-actions">
              <div className="author-actions">
                <button className="btn secondary small" type="button" disabled={!!busy} onClick={duplicate}><Copy size={15} /> Duplicate</button>
                {item.published && operator && <button className="btn secondary small" type="button" onClick={async () => {
                  const link = location.origin + "/assessments?challenge=" + encodeURIComponent(item.id);
                  try { await navigator.clipboard.writeText(link); setNotice("Candidate link copied."); }
                  catch { setError("Clipboard unavailable. Candidate link " + link); }
                }}><ClipboardCopy size={15} /> Copy candidate link</button>}
              </div>
              <div className="author-actions">
                <button className="btn secondary small" type="button" disabled={!!busy || !ready} onClick={verify}>Validate</button>
                <button className="btn secondary small" type="button" disabled={!!busy || !ready} onClick={() => persist(false)}>
                  <Save size={15} />{item.published ? "Unpublish" : "Save draft"}
                </button>
                <button className="btn primary small" type="button" disabled={!!busy || !ready} onClick={() => persist(true)}>
                  {item.published ? "Publish update" : "Validate and publish"}
                </button>
              </div>
            </div>}
          </section>
        )}
      </div>
    </>
  );
}

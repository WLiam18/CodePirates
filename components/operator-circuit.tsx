"use client";

import { useEffect, useState } from "react";
import { Flag, Plus } from "lucide-react";
import { DoodleLoading } from "./doodle-loading";
import { ErrorBox } from "./ui";
import { requestWhenReady } from "./types";

const levels = ["easy", "medium", "hard"] as const;
type Level = (typeof levels)[number];
type Choice = { text: string; feedback: string; points: number };
type Question = {
  id: string;
  difficulty: Level;
  skill: string;
  task: string;
  brief: string | null;
  published: boolean;
  choices: Choice[];
};
type Circuit = { enabled: boolean; skills: string[]; questions: Question[] };

export function OperatorCircuit() {
  const [circuit, setCircuit] = useState<Circuit>();
  const [level, setLevel] = useState<Level>("easy");
  const [draft, setDraft] = useState<Question>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    requestWhenReady<Circuit>("/operations/circuit", { signal: controller.signal })
      .then(setCircuit)
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, []);

  if (!circuit)
    return error ? <ErrorBox error={error} /> : <DoodleLoading label="Loading Circuit controls…" />;

  const questions = circuit.questions.filter((item) => item.difficulty === level);
  const selected = draft ?? questions[0];

  function select(question?: Question) {
    setDraft(question);
    setError("");
    setNotice("");
  }

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await requestWhenReady<{ enabled: boolean }>("/operations/circuit", {
        method: "PUT", data: { enabled },
      });
      setCircuit((previous) => previous && { ...previous, enabled: saved.enabled });
      setNotice(saved.enabled ? "New duels are open." : "New duels are paused.");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(question: Question, published: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await requestWhenReady<Question>("/operations/circuit/questions/" + question.id, {
        method: "PUT", data: { ...question, published },
      });
      setCircuit((previous) => previous && {
        ...previous,
        questions: previous.questions.some((item) => item.id === saved.id)
          ? previous.questions.map((item) => item.id === saved.id ? saved : item)
          : [...previous.questions, saved],
      });
      setDraft(saved);
      setNotice(published ? "Published to the Circuit question bank." : "Saved as a draft.");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ops-circuit">
      <section className="ops-card ops-circuit-access" aria-labelledby="ops-circuit-access-title">
        <div className="ops-circuit-access-title">
          <span className="ops-kpi-icon"><Flag size={17} aria-hidden="true" /></span>
          <div>
            <h2 id="ops-circuit-access-title">Duel access</h2>
            <p>{circuit.enabled ? "Players can start new duels." : "Players can finish existing duels."}</p>
          </div>
        </div>
        <div className="ops-circuit-controls">
          <span className={`ops-status ${circuit.enabled ? "active" : "waiting"}`}>
            {circuit.enabled ? "Open" : "Paused"}
          </span>
          <button type="button" className="studio-btn quiet" disabled={busy}
            onClick={() => void toggle(!circuit.enabled)}>
            {circuit.enabled ? "Pause new duels" : "Resume new duels"}
          </button>
        </div>
      </section>
      <ErrorBox error={error} />
      {notice && <p className="ops-circuit-notice" role="status">{notice}</p>}
      <div className="ops-circuit-grid">
        <section className="ops-card ops-circuit-list" aria-labelledby="ops-circuit-bank-title">
          <div className="ops-card-heading">
            <div>
              <h2 id="ops-circuit-bank-title">Question bank</h2>
              <p>{questions.length} {questions.length === 1 ? "question" : "questions"}</p>
            </div>
            <button type="button" className="studio-btn quiet" disabled={busy} onClick={() =>
              select({
                id: "custom-" + crypto.randomUUID(), difficulty: level, skill: circuit.skills[0],
                task: "", brief: "", published: false,
                choices: [20, 10, 0].map((points) => ({ points, text: "", feedback: "" })),
              })
            }><Plus size={15} /> New question</button>
          </div>
          <label className="ops-circuit-filter">
            Difficulty
            <select value={level} disabled={busy} onChange={(event) => {
              setLevel(event.target.value as Level);
              select();
            }}>
              {levels.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
          {questions.length ? (
            <ul>
              {questions.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-pressed={item.id === selected?.id} disabled={busy}
                    onClick={() => select(item)}>
                    <strong>{item.task}</strong>
                    <small>
                      {item.skill}
                      <span className={`ops-status ${item.published ? "active" : "invited"}`}>
                        {item.published ? "Published" : "Draft"}
                      </span>
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="ops-empty">No {level} questions yet.</p>}
        </section>
        {selected ? (
          <form className="ops-card ops-circuit-form" aria-labelledby="ops-circuit-editor-title" onSubmit={(event) => {
            event.preventDefault();
            void save(selected, true);
          }}>
            <div className="ops-card-heading">
              <div>
                <h2 id="ops-circuit-editor-title">{questions.some((item) => item.id === selected.id) ? "Edit question" : "New question"}</h2>
                <p className="ops-circuit-level">{selected.difficulty} difficulty</p>
              </div>
              <span className={`ops-status ${selected.published ? "active" : "invited"}`}>{selected.published ? "Published" : "Draft"}</span>
            </div>
            <fieldset disabled={busy}>
              <label>
                Skill
                <select value={selected.skill} onChange={(event) => setDraft({ ...selected, skill: event.target.value })}>
                  {circuit.skills.map((skill) => <option key={skill}>{skill}</option>)}
                </select>
              </label>
              <label>
                Scenario
                <textarea required maxLength={700} rows={3} value={selected.task}
                  onChange={(event) => setDraft({ ...selected, task: event.target.value })} />
              </label>
              <label>
                Player hint (optional)
                <textarea maxLength={300} rows={2} value={selected.brief ?? ""}
                  onChange={(event) => setDraft({ ...selected, brief: event.target.value })} />
              </label>
              <div className="ops-circuit-options">
                <h3>Answer choices</h3>
                {selected.choices.map((choice, index) => {
                  function updateChoice(field: "text" | "feedback", value: string) {
                    const choices = selected.choices.map((item, position) =>
                      position === index ? { ...item, [field]: value } : item);
                    setDraft({ ...selected, choices });
                  }
                  return (
                    <div className="ops-circuit-choice" key={choice.points} role="group" aria-labelledby={`ops-circuit-choice-${index}`}>
                      <div className="ops-circuit-choice-heading">
                        <h4 id={`ops-circuit-choice-${index}`}>{["Strongest prompt", "Partial answer", "Weak answer"][index]}</h4>
                        <span>{choice.points} points</span>
                      </div>
                      <label>Prompt
                        <textarea required maxLength={500} rows={2} value={choice.text}
                          onChange={(event) => updateChoice("text", event.target.value)} />
                      </label>
                      <label>Feedback
                        <textarea required maxLength={500} rows={2} value={choice.feedback}
                          onChange={(event) => updateChoice("feedback", event.target.value)} />
                      </label>
                    </div>
                  );
                })}
              </div>
              <div className="ops-actions ops-circuit-form-actions">
                <button type="button" className="studio-btn quiet" onClick={() => void save(selected, false)}>
                  {selected.published ? "Unpublish" : "Save draft"}
                </button>
                <button type="submit" className="studio-btn accent">
                  {selected.published ? "Publish update" : "Publish question"}
                </button>
              </div>
            </fieldset>
          </form>
        ) : <p className="ops-card ops-meta">Choose a question to edit or add one to this difficulty.</p>}
      </div>
    </div>
  );
}

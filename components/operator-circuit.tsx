"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { DoodleLoading } from "./doodle-loading";
import { ErrorBox, Pill } from "./ui";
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
    <section aria-labelledby="ops-circuit-title">
      <div className="dash-heading">
        <div>
          <h2 id="ops-circuit-title">Prompt Circuit</h2>
          <p>Edit questions and feedback for future duels.</p>
        </div>
        <div className="ops-actions">
          <Pill tone={circuit.enabled ? "green" : "amber"}>
            {circuit.enabled ? "New duels open" : "New duels paused"}
          </Pill>
          <button type="button" className="studio-btn quiet" disabled={busy}
            onClick={() => void toggle(!circuit.enabled)}>
            {circuit.enabled ? "Pause new duels" : "Resume new duels"}
          </button>
        </div>
      </div>
      <ErrorBox error={error} />
      {notice && <p className="ops-circuit-notice" role="status">{notice}</p>}
      <div className="manage-grid">
        <section className="panel manage-side ops-circuit-list" aria-label="Circuit question bank">
          <label>
            Difficulty
            <select value={level} disabled={busy} onChange={(event) => {
              setLevel(event.target.value as Level);
              select();
            }}>
              {levels.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <button type="button" className="btn secondary" disabled={busy} onClick={() =>
            select({
              id: "custom-" + crypto.randomUUID(), difficulty: level, skill: circuit.skills[0],
              task: "", brief: "", published: false,
              choices: [20, 10, 0].map((points) => ({ points, text: "", feedback: "" })),
            })
          }><Plus size={16} /> New question</button>
          <ul>
            {questions.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={item.id === selected?.id} disabled={busy}
                  onClick={() => select(item)}>
                  <strong>{item.task}</strong>
                  <small>{item.skill} · {item.published ? "Published" : "Draft"}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
        {selected && (
          <form className="panel ops-circuit-form" onSubmit={(event) => {
            event.preventDefault();
            void save(selected, true);
          }}>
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
                What should the player look for? (optional)
                <textarea maxLength={300} rows={2} value={selected.brief ?? ""}
                  onChange={(event) => setDraft({ ...selected, brief: event.target.value })} />
              </label>
              {selected.choices.map((choice, index) => {
                function updateChoice(field: "text" | "feedback", value: string) {
                  const choices = selected.choices.map((item, position) =>
                    position === index ? { ...item, [field]: value } : item);
                  setDraft({ ...selected, choices });
                }
                return (
                  <div className="ops-circuit-choice" key={choice.points}>
                    <h3>{["Strongest prompt", "Partial answer", "Weak answer"][index]} <small>{choice.points} points</small></h3>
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
              <div className="ops-actions">
                <button type="button" className="studio-btn quiet" onClick={() => void save(selected, false)}>
                  {selected.published ? "Unpublish" : "Save draft"}
                </button>
                <button type="submit" className="studio-btn accent">
                  {selected.published ? "Publish update" : "Publish question"}
                </button>
              </div>
            </fieldset>
          </form>
        )}
      </div>
    </section>
  );
}

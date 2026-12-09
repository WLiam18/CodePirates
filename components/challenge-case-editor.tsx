"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "./ui";
import type { TestCase } from "./types";
import "./challenge-case-editor.css";

type ValueType = "Text" | "Number" | "Yes or no" | "Null" | "List" | "Object";
const defaults: Record<ValueType, unknown> = {
  Text: "", Number: 0, "Yes or no": true, Null: null, List: [], Object: {},
};

function valueType(value: unknown): ValueType {
  if (value === null || value === undefined) return "Null";
  if (Array.isArray(value)) return "List";
  if (typeof value === "object") return "Object";
  if (typeof value === "number") return "Number";
  if (typeof value === "boolean") return "Yes or no";
  return "Text";
}

function NumberValue({ label, value, update }: { label: string; value: number; update: (value: number) => void }) {
  const [editing, setEditing] = useState<string>();
  return (
    <input type="number" step="any" aria-label={label} value={editing ?? String(value)}
      onBlur={() => setEditing(undefined)}
      onChange={(event) => {
        const text = event.target.value;
        setEditing(text);
        if (text && Number.isFinite(Number(text))) update(Number(text));
      }} />
  );
}

function ValueField({ label, value, update, depth = 0 }: {
  label: string; value: unknown; update: (value: unknown) => void; depth?: number;
}) {
  const kind = valueType(value);
  const entries = kind === "Object" ? Object.entries(value as Record<string, unknown>) : [];
  const items = kind === "List" ? value as unknown[] : [];
  return (
    <div className="case-value">
      <div className="case-value-top">
        <strong>{label}</strong>
        <select aria-label={label + " type"} value={kind} onChange={(event) => update(defaults[event.target.value as ValueType])}>
          {Object.keys(defaults).map(type => <option key={type}>{type}</option>)}
        </select>
      </div>
      {kind === "Text" && <input aria-label={label + " value"} value={String(value)} onChange={(event) => update(event.target.value)} />}
      {kind === "Number" && <NumberValue label={label + " value"} value={value as number} update={update} />}
      {kind === "Yes or no" && (
        <select aria-label={label + " value"} value={String(value)} onChange={(event) => update(event.target.value === "true")}>
          <option value="true">True</option><option value="false">False</option>
        </select>
      )}
      {kind === "Null" && <small>No value</small>}
      {depth >= 8 && (kind === "List" || kind === "Object") && <small>Deeply nested value. Choose a new type to replace it.</small>}
      {depth < 8 && kind === "List" && (
        <div className="case-value-children">
          {items.map((item, i) => (
            <div className="case-child" key={i}>
              <ValueField label={"Item " + (i + 1)} value={item} depth={depth + 1}
                update={(next) => update(items.map((current, index) => index === i ? next : current))} />
              <button type="button" className="icon-btn" aria-label={"Remove item " + (i + 1)}
                onClick={() => update(items.filter((_, index) => index !== i))}><Trash2 size={15} /></button>
            </div>
          ))}
          <button type="button" className="btn secondary small" onClick={() => update([...items, ""])}><Plus size={14} /> Add item</button>
        </div>
      )}
      {depth < 8 && kind === "Object" && (
        <div className="case-value-children">
          {entries.map(([name, item], i) => (
            <div className="case-child" key={i}>
              <div>
                <input aria-label={"Field " + (i + 1) + " name"} value={name} onChange={(event) => {
                  const next = event.target.value;
                  if (entries.some(([key], index) => index !== i && key === next)) return;
                  update(Object.fromEntries(entries.map((entry, index) => index === i ? [next, item] : entry)));
                }} />
                <ValueField label={"Field " + (i + 1) + " value"} value={item} depth={depth + 1}
                  update={(next) => update(Object.fromEntries(entries.map((entry, index) => index === i ? [name, next] : entry)))} />
              </div>
              <button type="button" className="icon-btn" aria-label={"Remove field " + (i + 1)}
                onClick={() => update(Object.fromEntries(entries.filter((_, index) => index !== i)))}><Trash2 size={15} /></button>
            </div>
          ))}
          <button type="button" className="btn secondary small" onClick={() => {
            let index = entries.length + 1;
            while (entries.some(([name]) => name === "field" + index)) index++;
            update(Object.fromEntries([...entries, ["field" + index, ""]]));
          }}><Plus size={14} /> Add field</button>
        </div>
      )}
    </div>
  );
}

function describe(value: unknown) {
  if (value === null || value === undefined) return "Null";
  const text = JSON.stringify(value);
  return text.length > 100 ? text.slice(0, 97) + "…" : text;
}

export function ChallengeCases({ cases, update, disabled }: {
  cases: TestCase[]; update: (cases: TestCase[]) => void; disabled: boolean;
}) {
  const [editing, setEditing] = useState<TestCase>();
  const original = editing && cases.find(item => item.id === editing.id);
  const publicCount = cases.filter(item => !item.hidden).length;
  return (
    <div className="challenge-cases">
      <div className="challenge-cases-header">
        <div><h3>Test coverage</h3><p>{publicCount} public · {cases.length - publicCount} hidden · {cases.filter(item => item.debug !== false).length} used in debugging</p></div>
        <button className="btn secondary small" type="button" disabled={disabled || cases.length >= 20}
          onClick={() => setEditing({ id: crypto.randomUUID(), name: "", args: [], expected: null, hidden: false, debug: true, weight: 1 })}>
          <Plus size={15} /> Add case
        </button>
      </div>
      {cases.length ? (
        <div className="challenge-cases-scroll">
          <table className="dash-table">
            <thead><tr><th>Test</th><th>Inputs</th><th>Expected result</th><th aria-label="Edit" /></tr></thead>
            <tbody>{cases.map(item => (
              <tr key={item.id}>
                <td><strong>{item.name}</strong><small>{item.hidden ? "Hidden" : "Public"}{item.debug !== false ? " · Debug" : ""}</small></td>
                <td><code>{item.args.length ? item.args.map(describe).join(", ") : "No arguments"}</code></td>
                <td><code>{describe(item.expected)}</code></td>
                <td><button className="table-link" type="button" disabled={disabled} onClick={() => setEditing(item)}
                  aria-label={"Edit " + item.name}>Edit</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <p>No test cases yet.</p>}
      {editing && (
        <Modal title={original ? "Edit test case" : "Add test case"} close={() => setEditing(undefined)}>
          <form className="case-form" onSubmit={(event) => {
            event.preventDefault();
            const saved = { ...editing, name: editing.name.trim() };
            if (!saved.name) return;
            update(original ? cases.map(item => item.id === saved.id ? saved : item) : [...cases, saved]);
            setEditing(undefined);
          }}>
            <div className="form-grid">
              <label className="full">Case name<input required maxLength={100} value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></label>
              <label>Visibility<select value={editing.hidden ? "hidden" : "public"} onChange={(event) => setEditing({ ...editing, hidden: event.target.value === "hidden" })}>
                <option value="public">Public</option><option value="hidden">Hidden</option>
              </select></label>
              <label>Points weight<input type="number" min={1} max={20} required value={editing.weight ?? 1}
                onChange={(event) => setEditing({ ...editing, weight: Number(event.target.value) })} /></label>
            </div>
            <label className="case-check"><input type="checkbox" checked={editing.debug !== false}
              onChange={(event) => setEditing({ ...editing, debug: event.target.checked })} /> Include in the debug round</label>
            <div className="case-inputs">
              <strong>Arguments in order</strong>
              {editing.args.map((value, index) => (
                <div className="case-child" key={index}>
                  <ValueField label={"Input " + (index + 1)} value={value}
                    update={(next) => setEditing({ ...editing, args: editing.args.map((item, i) => i === index ? next : item) })} />
                  <button type="button" className="icon-btn" aria-label={"Remove input " + (index + 1)}
                    onClick={() => setEditing({ ...editing, args: editing.args.filter((_, i) => i !== index) })}><Trash2 size={15} /></button>
                </div>
              ))}
              <button type="button" className="btn secondary small" disabled={editing.args.length >= 20}
                onClick={() => setEditing({ ...editing, args: [...editing.args, ""] })}><Plus size={14} /> Add input</button>
            </div>
            <ValueField label="Expected result" value={editing.expected} update={(expected) => setEditing({ ...editing, expected })} />
            <div className="modal-actions">
              {original && <button type="button" className="btn secondary" onClick={() => {
                update(cases.filter(item => item.id !== editing.id));
                setEditing(undefined);
              }}><Trash2 size={15} /> Remove case</button>}
              <button type="submit" className="btn primary" disabled={!editing.name.trim()}>Save case</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

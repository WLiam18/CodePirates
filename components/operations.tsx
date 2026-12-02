"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowUpRight,
  Building2,
  Clipboard,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { DoodleLoading } from "./doodle-loading";
import { GoogleButton, googleMessages, startGoogle } from "./google-sign-in";
import { Logo } from "./identity";
import { ErrorBox, Pill } from "./ui";
import { requestWhenReady, RequestError, type Challenge } from "./types";

const Admin = dynamic(() => import("./management").then((module) => module.Admin));
const OperatorCircuit = dynamic(() => import("./operator-circuit").then((module) => module.OperatorCircuit));
const sections = [
  ["clients", "Client workspaces"],
  ["assessments", "Global assessments"],
  ["circuit", "Prompt Circuit"],
] as const;

function GlobalAssessments() {
  const [items, setItems] = useState<Challenge[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    requestWhenReady<Challenge[]>("/operations/challenges", { signal: controller.signal })
      .then(setItems)
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, []);
  if (items) return <Admin workspace="" initial={items} changed={() => {}} operator />;
  return error ? <ErrorBox error={error} /> : <DoodleLoading label="Loading global assessments…" />;
}

type Client = {
  id: string;
  name: string;
  organization: string;
  has_admin: boolean;
  invite_expires: number | null;
};
type Invitation = { token: string; email_queued: boolean };
type Dashboard = {
  clients: Client[];
  database: "postgres" | "sqlite";
  mail_mode: "live" | "test" | "disabled";
  mail: { pending: number; sent: number; failed: number; skipped: number };
  audit: { action: string; workspace: string; occurred: number }[];
};

export function Operations() {
  const [section, setSection] = useState<(typeof sections)[number][0]>("clients");
  const [dashboard, setDashboard] = useState<Dashboard>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [renewal, setRenewal] = useState<Client>();
  const [link, setLink] = useState("");
  const [queued, setQueued] = useState(false);
  const [copied, setCopied] = useState(false);

  async function refresh() {
    setDashboard(await requestWhenReady<Dashboard>("/operations"));
  }

  useEffect(() => {
    const code = new URLSearchParams(location.search).get("google");
    const loginError =
      code === "operator_denied"
        ? "That Google account has no ProofLoop operator access."
        : code
          ? googleMessages[code] || "Sign-in did not finish."
          : "";
    refresh()
      .catch((reason: RequestError) =>
        setError(reason.status === 401 ? loginError : reason.message),
      )
      .finally(() => setLoading(false));
  }, []);

  async function signIn() {
    setBusy(true);
    setError("");
    try {
      await startGoogle("operator");
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  async function provision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    setLink("");
    setCopied(false);
    try {
      const result = await requestWhenReady<Invitation>(
        renewal
          ? "/operations/clients/" + renewal.id + "/invite"
          : "/operations/clients",
        {
          method: "POST",
          data: { name: fields.get("name"), email: fields.get("email") },
        },
      );
      setQueued(result.email_queued);
      setLink(
        location.origin + "/sign-up#invite=" + encodeURIComponent(result.token),
      );
      setRenewal(undefined);
      form.reset();
      await refresh();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!dashboard)
    return (
      <main className="ops-shell">
        <header className="dash-topbar">
          <Logo />
          <Link href="/">
            Home <ArrowUpRight size={14} />
          </Link>
        </header>
        <section className="ops-signin dash-card">
          <div className="portal-icon">
            <ShieldCheck size={23} />
          </div>
          <h1>ProofLoop operations</h1>
          <p>Sign in with your approved ProofLoop Google account.</p>
          <ErrorBox error={error} />
          {loading ? (
            <DoodleLoading label="Checking operator session…" />
          ) : (
            <GoogleButton disabled={busy} onClick={() => void signIn()}>
              {busy ? "Opening Google…" : "Continue with Google"}
            </GoogleButton>
          )}
        </section>
      </main>
    );

  return (
    <main className="ops-shell">
      <header className="dash-topbar">
        <Logo />
        <div className="ops-actions">
          <Link href="/workspace">
            My workspace <ArrowUpRight size={14} />
          </Link>
          <button
            type="button"
            className="studio-btn quiet"
            onClick={async () => {
              try {
                await requestWhenReady("/operations/logout", {
                  method: "POST",
                });
                location.replace("/operations");
              } catch (failure) {
                setError((failure as Error).message);
              }
            }}
          >
            <LogOut size={16} /> End operator session
          </button>
        </div>
      </header>
      <div className="dashboard-main">
        <div className="dash-heading">
          <div>
            <h1>ProofLoop operations</h1>
            <p>
              Manage client workspaces, independent assessments, and Prompt Circuit.
            </p>
          </div>
        </div>
        <ErrorBox error={error} />
        <nav className="ops-sections" aria-label="Operations sections">
          {sections.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={"studio-btn " + (section === key ? "accent" : "quiet")}
              aria-pressed={section === key}
              onClick={() => setSection(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        {section === "assessments" && <GlobalAssessments />}
        {section === "circuit" && <OperatorCircuit />}
        <div hidden={section !== "clients"}>
        <section className="ops-metrics" aria-label="Service status">
          {[
            [dashboard.clients.length, "Client workspaces"],
            [dashboard.mail.pending, "Emails queued"],
            [dashboard.mail.sent, "Provider accepted · 24h"],
            [dashboard.mail.failed, "Provider errors · 24h"],
          ].map(([value, label]) => (
            <article className="dash-card" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </article>
          ))}
        </section>
        <div className="team-grid">
          <section className="dash-card">
            <div className="dash-card-title">
              <h2>
                <Building2 size={17} /> Client workspaces
              </h2>
            </div>
            {dashboard.clients.length ? (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Organization</th>
                      <th>Administrator</th>
                      <th>Invitation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.clients.map((client) => (
                      <tr key={client.id}>
                        <td>
                          <strong>{client.organization}</strong>
                          {client.organization !== client.name && (
                            <small>{client.name}</small>
                          )}
                          <small title={client.id}>
                            Workspace ID {client.id.slice(0, 8)}
                          </small>
                        </td>
                        <td>
                          <Pill>
                            {client.has_admin
                              ? "Active"
                              : client.invite_expires
                                ? "Invited"
                                : "Invite expired"}
                          </Pill>
                        </td>
                        <td>
                          {!client.has_admin && (
                            <button
                              className="table-link"
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRenewal(client);
                                setLink("");
                              }}
                            >
                              Renew
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="ops-muted">
                Client workspaces will appear here after you provision them.
              </p>
            )}
          </section>
          <section className="dash-card">
            <div className="dash-card-title">
              <h2>
                {renewal
                  ? "Renew administrator invitation"
                  : "Create client workspace"}
              </h2>
            </div>
            <form className="drive-form-fields" onSubmit={provision}>
              {renewal ? (
                <p>{renewal.name}</p>
              ) : (
                <label>
                  Organization name
                  <input name="name" required maxLength={100} />
                </label>
              )}
              <label>
                Administrator work email
                <input
                  name="email"
                  type="email"
                  autoComplete="off"
                  required
                  maxLength={254}
                />
              </label>
              <button className="studio-btn accent" disabled={busy}>
                {busy
                  ? "Saving…"
                  : renewal
                    ? "Renew invitation"
                    : "Create workspace and invite"}
              </button>
              {renewal && (
                <button
                  className="studio-btn quiet"
                  type="button"
                  disabled={busy}
                  onClick={() => setRenewal(undefined)}
                >
                  Cancel renewal
                </button>
              )}
            </form>
            {link && (
              <div className="team-invite">
                <label>
                  {queued
                    ? "Email queued · Invitation valid for 24 hours"
                    : "Share this private link · Valid for 24 hours"}
                  <input
                    readOnly
                    value={link}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </label>
                <button
                  className="studio-btn quiet"
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setCopied(true);
                    } catch {
                      setError("Select and copy the invitation link.");
                    }
                  }}
                >
                  <Clipboard size={16} />
                  {copied ? "Copied" : "Copy invitation"}
                </button>
              </div>
            )}
          </section>
        </div>
        <section className="dash-card ops-activity">
          <div className="dash-card-title">
            <h2>Operational activity</h2>
            <Pill>
              {dashboard.mail_mode === "live"
                ? "Email provider configured"
                : dashboard.mail_mode === "test"
                  ? "Email test mode"
                  : "Email disabled"}
            </Pill>
          </div>
          <p className="ops-muted">
            Database{" "}
            {dashboard.database === "postgres" ? "PostgreSQL" : "SQLite"} ·{" "}
            {dashboard.mail.skipped} emails skipped in 24h
          </p>
          {dashboard.audit.length > 0 && (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Workspace</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.audit.map((event, index) => (
                    <tr key={event.occurred + "-" + index}>
                      <td>{event.action}</td>
                      <td>{event.workspace}</td>
                      <td>
                        {new Date(event.occurred * 1000).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
      </div>
    </main>
  );
}

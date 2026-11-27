"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  CircleHelp,
  Code2,
  LayoutGrid,
  Menu,
  Settings2,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
  Zap,
} from "lucide-react";
import { Admin, Evaluate, RoleGate } from "../components/management";
import {
  Brand,
  ChallengeCard,
  ErrorBox,
  Home,
  Modal,
  Pill,
} from "../components/ui";
import { Workspace } from "../components/workspace";
import {
  type Challenge,
  type Credentials,
  type Session,
  type Summary,
  format,
  languageName,
  request,
} from "../components/types";

const entries = [
  { id: "home", label: "Overview", icon: LayoutGrid },
  { id: "candidate", label: "Candidate workspace", icon: Code2 },
  { id: "admin", label: "Challenge setup", icon: Settings2 },
  { id: "evaluation", label: "Scorecards", icon: BarChart3 },
];

export default function Page() {
  const [page, setPage] = useState("home");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [open, setOpen] = useState<Challenge>();
  const [session, setSession] = useState<Session>();
  const [credentials, setCredentials] = useState<Credentials>();
  const [name, setName] = useState("");
  const [provider, setProvider] = useState(false);
  const [info, setInfo] = useState(false);
  const [key, setKey] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [admin, setAdmin] = useState<Challenge[]>();
  const [evaluation, setEvaluation] = useState<Summary[]>();
  const [error, setError] = useState("");
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [online, setOnline] = useState(false);

  function refresh() {
    return request<Challenge[]>("/challenges").then((result) => {
      setChallenges(result);
      setOnline(true);
      return result;
    });
  }
  useEffect(() => {
    const slug = new URLSearchParams(location.search).get("challenge");
    refresh()
      .then((result) => {
        if (slug) {
          const chosen = result.find((c) => c.id === slug);
          setPage("candidate");
          if (chosen) setOpen(chosen);
          else setError("This challenge link is unavailable.");
        }
      })
      .catch((failure) => setError(failure.message));
    try {
      const resume = JSON.parse(
        sessionStorage.getItem("proofloop-session") || "null",
      ) as Credentials | null;
      if (resume)
        request<Session>("/sessions/" + resume.id, { access: resume.access })
          .then((result) => {
            setCredentials(resume);
            setSession(result);
            if (!slug) setPage("candidate");
          })
          .catch(() => sessionStorage.removeItem("proofloop-session"));
    } catch {
      sessionStorage.removeItem("proofloop-session");
    }
  }, []);

  function go(value: string) {
    setPage(value);
    setMobile(false);
    setError("");
  }
  function choose(challenge: Challenge) {
    setOpen(challenge);
    setJoinError("");
    setName("");
  }
  function settings() {
    setKey(sessionStorage.getItem("proofloop-groq") || "");
    setProvider(true);
  }

  async function join() {
    if (!open) return;
    setJoining(true);
    setJoinError("");
    try {
      const result = await request<{ access: string; session: Session }>(
        "/challenges/" + open.id + "/join",
        { method: "POST", data: { candidate: name } },
      );
      const data = { id: result.session.id, access: result.access };
      sessionStorage.setItem("proofloop-session", JSON.stringify(data));
      setCredentials(data);
      setSession(result.session);
      setOpen(undefined);
      if (location.search) history.replaceState(null, "", location.pathname);
      go("candidate");
    } catch (failure) {
      setJoinError((failure as Error).message);
    } finally {
      setJoining(false);
    }
  }

  async function unlock(value: string, target: string) {
    if (target === "admin")
      setAdmin(
        await request<Challenge[]>("/admin/challenges", { workspace: value }),
      );
    else
      setEvaluation(
        await request<Summary[]>("/evaluation", { workspace: value }),
      );
    setWorkspace(value);
  }

  function navigate(value: string) {
    go(value);
    if (workspace && (value === "admin" || value === "evaluation"))
      unlock(workspace, value).catch(() => {
        if (value === "admin") setAdmin(undefined);
        else setEvaluation(undefined);
      });
  }

  return (
    <div className={"shell " + (page === "candidate" && session ? "wide" : "")}>
      {mobile && (
        <button
          className="navigation-overlay"
          aria-label="Close menu"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={"sidebar " + (mobile ? "sidebar-open" : "")}>
        <button
          className="brand-button"
          onClick={() => navigate("home")}
          aria-label="ProofLoop overview"
        >
          <Brand />
        </button>
        <div className="workspace-name">
          <span className="workspace-mark">P</span>
          <div>
            <strong>ProofLoop Studio</strong>
            <small>Assessment workspace</small>
          </div>
        </div>
        <span className="nav-label">WORKSPACE</span>
        <nav aria-label="Workspace">
          {entries.map((entry) => (
            <button
              key={entry.id}
              className={entry.id === page ? "active" : ""}
              onClick={() => navigate(entry.id)}
            >
              <entry.icon size={18} />
              {entry.label}
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <button onClick={settings}>
            <Sparkles size={17} /> Provider settings
          </button>
          <button onClick={() => setInfo(true)}>
            <CircleHelp size={17} /> Assessment guide
          </button>
          <div className="side-status">
            <span className={online ? "dot" : "dot offline"} />
            {online ? "Assessment API online" : "Connecting to assessment API"}
          </div>
        </div>
      </aside>
      <div className="body">
        <header className="topbar">
          <div>
            <button
              className="icon-btn menu-btn"
              onClick={() => setMobile(!mobile)}
              aria-label="Toggle menu"
            >
              {mobile ? <X size={20} /> : <Menu size={20} />}
            </button>
            <span className="breadcrumb">
              Studio <span>/</span>{" "}
              <strong>{entries.find((e) => e.id === page)?.label}</strong>
            </span>
          </div>
          <div>
            <Pill tone="green">
              <ShieldCheck size={14} /> Evidence tracked
            </Pill>
            <span className="avatar" aria-hidden="true">
              PL
            </span>
          </div>
        </header>
        <main className="main">
          <ErrorBox error={error} />
          {page === "home" && (
            <Home challenges={challenges} open={choose} navigate={navigate} />
          )}
          {page === "candidate" &&
            (session && credentials ? (
              <Workspace
                key={session.id}
                incoming={session}
                credentials={credentials}
                update={setSession}
                provider={settings}
              />
            ) : (
              <>
                <div className="page-heading">
                  <div className="eyebrow">CANDIDATE WORKSPACE</div>
                  <h1>Choose an assessment</h1>
                  <p>Your timer starts when you enter the workspace.</p>
                </div>
                <div className="challenge-list">
                  {challenges.map((c) => (
                    <ChallengeCard
                      key={c.id}
                      challenge={c}
                      onClick={() => choose(c)}
                    />
                  ))}
                </div>
              </>
            ))}
          {page === "admin" &&
            (admin ? (
              <Admin
                key={"admin-" + workspace}
                workspace={workspace}
                initial={admin}
                changed={() => {
                  void refresh();
                }}
              />
            ) : (
              <RoleGate
                key="admin"
                role="Administrator"
                login={(value) => unlock(value, "admin")}
              />
            ))}
          {page === "evaluation" &&
            (evaluation ? (
              <Evaluate
                key={"evaluator-" + workspace}
                workspace={workspace}
                initial={evaluation}
              />
            ) : (
              <RoleGate
                key="evaluator"
                role="Evaluator"
                login={(value) => unlock(value, "evaluation")}
              />
            ))}
        </main>
      </div>
      {open && (
        <Modal title={open.title} close={() => setOpen(undefined)}>
          <p>{open.description}</p>
          <div className="join-meta">
            <Pill>
              <Timer size={14} />
              {open.minutes} minutes
            </Pill>
            <Pill>
              <Zap size={14} />
              {format(open.budget)} tokens
            </Pill>
            <Pill>{languageName(open.language)}</Pill>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void join();
            }}
          >
            <label>
              Candidate name
              <input
                maxLength={80}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                autoComplete="name"
              />
            </label>
            <p>
              Your timer begins when you start. Prompts, revisions, runs, and
              tab or paste events are recorded for evaluator review.
            </p>
            <ErrorBox error={joinError} />
            <div className="modal-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setOpen(undefined)}
              >
                Cancel
              </button>
              <button className="btn primary" disabled={joining}>
                {joining ? "Starting…" : "Start timed assessment"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {provider && (
        <Modal title="Provider settings" close={() => setProvider(false)}>
          <p>
            Use a Groq API key for live code generation when the assessment host
            hasn’t configured one. The key stays in this browser tab’s session
            storage and is sent with your AI requests.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (key.trim())
                sessionStorage.setItem("proofloop-groq", key.trim());
              else sessionStorage.removeItem("proofloop-groq");
              setProvider(false);
            }}
          >
            <label>
              Groq API key
              <input
                value={key}
                onChange={(e) => setKey(e.target.value)}
                type="password"
                autoComplete="off"
                placeholder="gsk_…"
              />
            </label>
            <div className="modal-actions">
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noreferrer"
              >
                Get a Groq key
              </a>
              <button className="btn primary">Save settings</button>
            </div>
          </form>
        </Modal>
      )}
      {info && (
        <Modal title="Assessment guide" close={() => setInfo(false)}>
          <p>
            Start with the challenge brief and ask the AI for a focused
            implementation. Review the proposed changes before applying them.
          </p>
          <p>
            Run public tests, attach a failure when useful, and submit the
            build. A full pass starts an independent debug phase with a
            controlled regression.
          </p>
          <p>
            Scorecards include prompt quality (40), improvement (10), build
            tests (30), and debug tests (20). Token use appears alongside the
            score.
          </p>
        </Modal>
      )}
    </div>
  );
}

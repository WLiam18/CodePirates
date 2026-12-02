"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesColumn,
  CircleUserRound,
  CodeXml,
  Copy,
  LogOut,
  ListChecks,
  UsersRound,
} from "lucide-react";
import { Logo } from "./identity";
import { DoodleLoading } from "./doodle-loading";
import { AccountAvatar, AccountProfile } from "./profile";
import { ErrorBox } from "./ui";
import {
  request,
  roleLabel,
  type Account,
  type Challenge,
  type Summary,
} from "./types";

import {
  isAttemptId,
  workspacePath,
  workspaceTab,
  workspaceTabs,
  type WorkspaceTab,
} from "../lib/workspace-routes";

const loading = () => (
  <DoodleLoading label="Loading workspace section…" centered />
);
const Admin = dynamic(
  () => import("./management").then((module) => module.Admin),
  { loading },
);
const Evaluate = dynamic(
  () => import("./management").then((module) => module.Evaluate),
  { loading },
);
const AssessmentInvitations = dynamic(
  () => import("./placement").then((module) => module.AssessmentInvitations),
  { loading },
);
const PlacementDrives = dynamic(
  () => import("./placement").then((module) => module.PlacementDrives),
  { loading },
);
const CandidateHome = dynamic(
  () => import("./candidate-home").then((module) => module.CandidateHome),
  { loading },
);

const navigation = [
  { id: "assessments", label: "Assessments", icon: ListChecks },
  { id: "candidate", label: "My assessments", icon: CodeXml },
  { id: "challenges", label: "Challenges", icon: CodeXml },
  { id: "scorecards", label: "Scorecards", icon: ChartNoAxesColumn },
  { id: "drives", label: "Placement drives", icon: CalendarDays },
  { id: "team", label: "Team access", icon: UsersRound },
  { id: "profile", label: "Profile", icon: CircleUserRound },
] as const;

type Review = { id: string; title: string };

export function WorkspaceDashboard({ account }: { account: Account }) {
  const query = useSearchParams();
  const [user, setUser] = useState(account);
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review>();
  const tab = workspaceTab(user.role, query.get("view"));
  const candidateDrive = query.get("drive");
  const driveId =
    tab === "scorecards" && isAttemptId(candidateDrive)
      ? candidateDrive
      : undefined;
  const allowedTabs: readonly WorkspaceTab[] = workspaceTabs[user.role];
  const administrator = user.role === "admin";

  useEffect(() => {
    function openLegacyProfile() {
      if (location.hash !== "#profile") return;
      const next = new URLSearchParams(location.search);
      next.set("view", "profile");
      next.delete("drive");
      history.replaceState(null, "", "/workspace?" + next);
    }
    openLegacyProfile();
    window.addEventListener("hashchange", openLegacyProfile);
    return () => window.removeEventListener("hashchange", openLegacyProfile);
  }, []);

  function show(tab: WorkspaceTab, drive?: string) {
    history.pushState(null, "", workspacePath(tab, drive));
  }

  function reviewCampaign(id: string, title: string) {
    setReview({ id, title });
    show("scorecards", id);
  }

  async function logout() {
    try {
      await request("/account/logout", { method: "POST" });
      location.replace("/sign-in");
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <div className="dashboard">
      <aside className="dash-sidebar">
        <Logo />
        <div className="dash-organization">
          <span>{user.workspace.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.workspace}</strong>
            <small>
              {user.demo
                ? "Demo workspace"
                : user.role === "candidate"
                  ? "Candidate account"
                  : "Hiring workspace"}
            </small>
          </div>
        </div>
        <nav aria-label="Hiring workspace">
          {navigation
            .filter((item) => allowedTabs.includes(item.id))
            .map(({ id, icon: Icon, label }) => (
              <Link
                key={id}
                href={workspacePath(id)}
                prefetch={false}
                aria-current={tab === id ? "page" : undefined}
                onNavigate={(event) => {
                  event.preventDefault();
                  show(id);
                }}
              >
                <Icon size={18} />
                {label}
              </Link>
            ))}
        </nav>
        <div className="dash-sidebar-footer">
          {user.demo ? (
            <Link href="/sign-in" className="demo-role-switch">
              <CircleUserRound size={17} /> Switch demo role{" "}
              <ArrowUpRight size={13} />
            </Link>
          ) : (
            <Link href="/assessments">
              <CodeXml size={17} /> Try an assessment <ArrowUpRight size={13} />
            </Link>
          )}
          <div className="dash-identity">
            <AccountAvatar name={user.name} avatar={user.avatar} />
            <div>
              <strong>{user.name}</strong>
              <small>{roleLabel[user.role]}</small>
            </div>
            <button
              className="dash-icon"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="dash-body">
        <header className="dash-topbar">
          <span>
            {user.workspace} <span aria-hidden="true">/</span>{" "}
            <b>{navigation.find((item) => item.id === tab)?.label}</b>
          </span>
          <Link href="/join">
            Candidate check-in <ArrowUpRight size={14} />
          </Link>
        </header>
        <main className="dashboard-main">
          <ErrorBox error={error} />
          {user.role === "candidate" && tab === "candidate" && (
            <CandidateHome />
          )}
          {administrator && tab === "assessments" && (
            <AssessmentInvitations onReview={reviewCampaign} />
          )}
          {administrator && tab === "drives" && (
            <PlacementDrives
              emailMode={user.email_mode}
              onReview={reviewCampaign}
            />
          )}
          {administrator && tab === "challenges" && <ChallengeAdmin />}
          {tab === "scorecards" && allowedTabs.includes("scorecards") && (
            <>
              {driveId && (
                <div className="dash-filter">
                  <button
                    className="dash-back"
                    onClick={() => show("scorecards")}
                  >
                    <ArrowLeft size={16} /> All scorecards
                  </button>
                  <span>
                    {review?.id === driveId
                      ? review.title
                      : "Selected assessment"}
                  </span>
                </div>
              )}
              <WorkspaceScores key={driveId || "all"} driveId={driveId} />
            </>
          )}
          {administrator && tab === "team" && <Team />}
          {tab === "profile" && (
            <AccountProfile account={user} onSave={setUser} />
          )}
        </main>
      </div>
    </div>
  );
}

function ChallengeAdmin() {
  const [records, setRecords] = useState<Challenge[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    request<Challenge[]>("/admin/challenges")
      .then(setRecords)
      .catch((failure: Error) => setError(failure.message));
  }, []);
  return records ? (
    <Admin workspace="" initial={records} changed={() => {}} />
  ) : (
    <>
      <ErrorBox error={error} />
      {!error && <DoodleLoading label="Loading challenges…" />}
    </>
  );
}

function WorkspaceScores({ driveId }: { driveId?: string }) {
  const [records, setRecords] = useState<Summary[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    request<Summary[]>(
      "/evaluation" +
        (driveId ? "?drive_id=" + encodeURIComponent(driveId) : ""),
    )
      .then(setRecords)
      .catch((failure: Error) => setError(failure.message));
  }, [driveId]);
  return records ? (
    <Evaluate workspace="" initial={records} driveId={driveId} />
  ) : (
    <>
      <ErrorBox error={error} />
      {!error && <DoodleLoading label="Loading scorecards…" />}
    </>
  );
}

type Member = Pick<Account, "name" | "email" | "role">;

function Team() {
  const [members, setMembers] = useState<Member[]>();
  const [listError, setListError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invitation, setInvitation] = useState("");
  const [emailQueued, setEmailQueued] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    request<Member[]>("/team")
      .then(setMembers)
      .catch((failure: Error) => setListError(failure.message));
  }, []);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setInvitation("");
    setEmailQueued(false);
    setCopied(false);
    try {
      const result = await request<{ token: string; email_queued?: boolean }>(
        "/team/invitations",
        {
          method: "POST",
          data: { email: fields.get("email") },
        },
      );
      setInvitation(
        location.origin + "/sign-up#invite=" + encodeURIComponent(result.token),
      );
      setEmailQueued(Boolean(result.email_queued));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="dash-heading">
        <div>
          <h1>Team access</h1>
          <p>
            Invite an evaluator to review your workspace’s assessment results.
          </p>
        </div>
      </div>
      <div className="team-grid">
        <section className="dash-card">
          <div className="dash-card-title">
            <h2>Workspace members</h2>
          </div>
          <ErrorBox error={listError} />
          {members ? (
            <div className="dash-table-wrap">
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.email}>
                      <td>
                        <strong>{member.name}</strong>
                        <small>{member.email}</small>
                      </td>
                      <td>
                        {member.role === "admin"
                          ? "Administrator"
                          : "Evaluator"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            !listError && <DoodleLoading label="Loading members…" />
          )}
        </section>
        <section className="dash-card">
          <div className="dash-card-title">
            <h2>
              <CircleUserRound size={17} /> Invite an evaluator
            </h2>
          </div>
          <form className="drive-form-fields" onSubmit={invite}>
            <label>
              Email address
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                placeholder="name@company.com"
              />
            </label>
            <p>
              Evaluators can review attempts, adjust rubric scores, and export
              scorecards.
            </p>
            <ErrorBox error={error} />
            <button className="studio-btn accent" disabled={busy}>
              {busy ? "Creating…" : "Create invitation"}
            </button>
            {invitation && (
              <div className="team-invite">
                <label>
                  {emailQueued
                    ? "Email queued. This link expires in seven days."
                    : "Share this one-time link. It expires in seven days."}
                  <input
                    readOnly
                    value={invitation}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </label>
                <button
                  type="button"
                  className="studio-btn quiet"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(invitation);
                      setCopied(true);
                    } catch {
                      setError("Select the invitation link to copy it.");
                    }
                  }}
                >
                  <Copy size={16} />
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            )}
          </form>
        </section>
      </div>
    </>
  );
}

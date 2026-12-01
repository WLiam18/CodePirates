"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { Logo } from "../../components/identity";
import { Admin, Evaluate } from "../../components/management";
import {
  AssessmentInvitations,
  PlacementDrives,
} from "../../components/placement";
import { AccountAvatar, AccountProfile } from "../../components/profile";
import { CandidateHome } from "../../components/candidate-home";
import { ErrorBox } from "../../components/ui";
import {
  request,
  RequestError,
  roleLabel,
  type Account,
  type Challenge,
  type Summary,
} from "../../components/types";

const navigation = [
  { id: "assessments", label: "Assessments", icon: ListChecks },
  { id: "candidate", label: "My assessments", icon: CodeXml },
  { id: "challenges", label: "Challenges", icon: CodeXml },
  { id: "scorecards", label: "Scorecards", icon: ChartNoAxesColumn },
  { id: "drives", label: "Placement drives", icon: CalendarDays },
  { id: "team", label: "Team access", icon: UsersRound },
  { id: "profile", label: "Profile", icon: CircleUserRound },
] as const;

type Tab = (typeof navigation)[number]["id"];
type Review = { id: string; title: string };
const tabsByRole: Record<Account["role"], Tab[]> = {
  admin: [
    "assessments",
    "challenges",
    "scorecards",
    "drives",
    "team",
    "profile",
  ],
  evaluator: ["scorecards", "profile"],
  candidate: ["candidate", "profile"],
};

export default function WorkspacePage() {
  const router = useRouter();
  const [user, setUser] = useState<Account>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState<Tab>("assessments");
  const [review, setReview] = useState<Review>();

  useEffect(() => {
    let active = true;
    let retry: ReturnType<typeof setTimeout>;
    async function profile(attempt = 0) {
      try {
        const account = await request<Account>("/account");
        if (active) {
          setUser(account);
          setTab(
            window.location.hash === "#profile"
              ? "profile"
              : tabsByRole[account.role][0],
          );
          setError("");
        }
      } catch (failure) {
        if (!active) return;
        if (
          failure instanceof RequestError &&
          failure.retryAfter &&
          attempt < 18
        ) {
          retry = setTimeout(
            () => void profile(attempt + 1),
            failure.retryAfter * 1000,
          );
        } else if (failure instanceof RequestError && failure.status === 401) {
          router.replace("/sign-in");
        } else setError((failure as Error).message);
      }
    }
    void profile();
    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, [router, reload]);

  async function logout() {
    try {
      await request("/account/logout", { method: "POST" });
      router.replace("/sign-in");
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  if (!user)
    return (
      <main className="studio-width dash-loading">
        <Logo />
        <h1>{error ? "Workspace unavailable" : "Opening your workspace…"}</h1>
        <ErrorBox error={error} />
        {error && (
          <button
            className="studio-btn quiet"
            onClick={() => {
              setError("");
              setReload(reload + 1);
            }}
          >
            Retry
          </button>
        )}
      </main>
    );
  const administrator = user.role === "admin";
  const allowedTabs = tabsByRole[user.role];

  return (
    <div className="dashboard">
      <aside className="dash-sidebar">
        <Logo />
        <div className="dash-organization">
          <span>{user.workspace.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.workspace}</strong>
            <small>{user.demo ? "Demo workspace" : "Hiring workspace"}</small>
          </div>
        </div>
        <nav aria-label="Hiring workspace">
          {navigation
            .filter((item) => allowedTabs.includes(item.id))
            .map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => {
                  setTab(id);
                  setReview(undefined);
                }}
              >
                <Icon size={18} />
                {label}
              </button>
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
            <AssessmentInvitations
              onReview={(id, title) => {
                setReview({ id, title });
                setTab("scorecards");
              }}
            />
          )}
          {administrator && tab === "drives" && (
            <PlacementDrives
              emailMode={user.email_mode}
              onReview={(id, title) => {
                setReview({ id, title });
                setTab("scorecards");
              }}
            />
          )}
          {administrator && tab === "challenges" && <ChallengeAdmin />}
          {tab === "scorecards" && allowedTabs.includes("scorecards") && (
            <>
              {review && (
                <div className="dash-filter">
                  <button
                    className="dash-back"
                    onClick={() => setReview(undefined)}
                  >
                    <ArrowLeft size={16} /> All scorecards
                  </button>
                  <span>{review.title}</span>
                </div>
              )}
              <WorkspaceScores key={review?.id || "all"} driveId={review?.id} />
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
      {!error && <p>Loading challenges…</p>}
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
      {!error && <p>Loading scorecards…</p>}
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
            !listError && <p className="drive-form-fields">Loading members…</p>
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

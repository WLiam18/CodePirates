import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardList,
  CodeXml,
  Fingerprint,
  LayoutGrid,
  ScanLine,
} from "lucide-react";
import { Logo, StudioFooter } from "../components/identity";

const sample = [
  {
    name: "Maya Chen",
    initials: "MC",
    task: "Usage Rollup",
    color: "lavender",
  },
  {
    name: "Sam Rivera",
    initials: "SR",
    task: "Retry Scheduler",
    color: "yellow",
  },
  { name: "Noor Patel", initials: "NP", task: "Invoice Total", color: "mint" },
];

const workflow = [
  {
    icon: CalendarDays,
    title: "Schedule the drive",
    text: "Import an Excel roster, choose a problem pool, and set one testing window for the batch.",
  },
  {
    icon: CodeXml,
    title: "Watch the work unfold",
    text: "Candidates use AI, run tests, and debug a controlled regression inside a timed workspace.",
  },
  {
    icon: ClipboardList,
    title: "Review the evidence",
    text: "Compare the code, prompts, test passes, and token use behind each explainable score.",
  },
];

export default function LandingPage() {
  return (
    <div className="public-site">
      <header className="studio-header studio-width">
        <Logo />
        <nav aria-label="Main navigation">
          <a href="#workflow">How it works</a>
          <Link href="/practice">Practice</Link>
          <Link href="/join">Candidate check-in</Link>
        </nav>
        <div className="studio-header-actions">
          <Link className="studio-signin" href="/sign-in">
            Sign in
          </Link>
          <Link className="studio-btn dark" href="/sign-up">
            Get started <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>
      <main className="studio-width">
        <section className="landing-hero" aria-labelledby="hero-heading">
          <div className="landing-message">
            <p className="studio-kicker">
              <span /> Technical hiring with AI
            </p>
            <h1 id="hero-heading">
              See how
              <br />
              developers <em>work.</em>
            </h1>
            <p className="hero-description">
              Run AI-assisted coding assessments and campus placement drives.
              See how candidates prompt, test, and repair the code they ship.
            </p>
            <div className="landing-actions">
              <Link className="studio-btn accent" href="/sign-up">
                Create a workspace <ArrowRight size={19} />
              </Link>
              <Link className="studio-btn quiet" href="/practice">
                <CodeXml size={18} /> Try an assessment
              </Link>
            </div>
            <div className="hero-meta">
              <span>
                <Check size={15} /> Live AI workspace
              </span>
              <span>
                <Check size={15} /> Scheduled batch access
              </span>
            </div>
          </div>
          <figure
            className="drive-preview"
            aria-label="Example placement drive showing assigned challenges and a scheduled check-in"
          >
            <div className="preview-circle circle-one" />
            <div className="preview-circle circle-two" />
            <div className="preview-circle circle-three" />
            <div className="preview-top">
              <span>
                <span className="preview-dot" /> Placement drive preview
              </span>
              <LayoutGrid size={16} />
            </div>
            <div className="preview-window">
              <div className="preview-window-top">
                <div className="preview-window-icon">
                  <CalendarDays size={19} />
                </div>
                <span>Placement drives</span>
                <span className="preview-window-dots">•••</span>
              </div>
              <div className="preview-content">
                <div className="preview-title">
                  <div>
                    <p>FALL RECRUITING</p>
                    <h2>Engineering intake</h2>
                  </div>
                  <span className="preview-status">
                    <i /> Scheduled
                  </span>
                </div>
                <div className="preview-time">
                  <CalendarDays size={14} /> October 12 <span>·</span> 10:00 –
                  11:30
                </div>
                <div className="preview-list">
                  <div className="preview-cols">
                    <span>Candidate</span>
                    <span>Assigned challenge</span>
                  </div>
                  {sample.map((person) => (
                    <div className="preview-row" key={person.name}>
                      <span>
                        <i className={person.color}>{person.initials}</i>
                        {person.name}
                      </span>
                      <span>{person.task}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="preview-ticket">
              <span className="ticket-icon">
                <ScanLine size={25} />
              </span>
              <div>
                <b>Candidate check-in</b>
                <span>Timed access · Unique code</span>
              </div>
              <ArrowUpRight size={16} />
            </div>
            <figcaption>Roster → invite → assessment</figcaption>
          </figure>
        </section>
        <section
          className="studio-workflow"
          id="workflow"
          aria-labelledby="workflow-heading"
        >
          <div className="workflow-heading">
            <div>
              <p className="studio-kicker">
                <span /> The assessment workflow
              </p>
              <h2 id="workflow-heading">From roster to review.</h2>
            </div>
            <a href="#workflow-steps" aria-label="See assessment steps">
              <ArrowDown size={20} />
            </a>
          </div>
          <div className="workflow-steps" id="workflow-steps">
            {workflow.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <span className="workflow-icon">
                  <Icon size={23} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="landing-checkin">
          <div className="landing-checkin-icon">
            <Fingerprint size={32} />
          </div>
          <div>
            <h2>Have an invitation?</h2>
            <p>
              Enter the code from your hiring team or scan the QR in your
              invite.
            </p>
          </div>
          <Link className="studio-btn dark" href="/join">
            Check in <ArrowRight size={17} />
          </Link>
        </section>
      </main>
      <StudioFooter />
    </div>
  );
}

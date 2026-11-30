import Link from "next/link";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bug,
  CalendarDays,
  Check,
  ChevronDown,
  CodeXml,
  GitBranch,
  LayoutGrid,
  ListChecks,
  MessageSquareText,
  Zap,
} from "lucide-react";
import { Logo, StudioFooter } from "../components/identity";

const workflow = [
  {
    icon: MessageSquareText,
    title: "Prompt with a purpose",
    text: "Guide a live coding assistant, review its changes, and see how each request draws from a shared token budget.",
  },
  {
    icon: Bug,
    title: "Diagnose an injected bug",
    text: "A passing build unlocks a reproducible regression. Explain the failure to the assistant, review the repair, and run the tests again.",
  },
  {
    icon: ListChecks,
    title: "See what earned the score",
    text: "Review prompt quality, improvement, and test outcomes alongside the exact prompts, revisions, and token receipts.",
  },
];

const questions = [
  {
    title: "Why assess how someone prompts AI?",
    answer:
      "A good prompt gives the assistant a problem it can act on and a result the developer can check. We look for clear constraints, useful examples, and follow-up prompts that respond to what actually happened.",
  },
  {
    title: "Where do algorithm practice and coding puzzles fit?",
    answer:
      "Coding puzzles help build fluency with algorithms and data structures. ProofLoop assesses the everyday skill of guiding an assistant, checking its work, and explaining a repair when a test fails.",
  },
  {
    title: "Is this like HackerRank’s Chakra?",
    answer:
      "HackerRank describes Chakra as an AI interviewer that can include hands-on coding tasks. ProofLoop focuses on a timed coding exercise with a shared token budget, a reproducible debugging round, and a scorecard hiring teams can trace back to the work.",
    source: {
      url: "https://support.hackerrank.com/articles/6908366644-introduction-to-ai-interviewer",
      label: "HackerRank’s introduction to Chakra",
    },
  },
  {
    title: "Why does a bug appear after the tests pass?",
    answer:
      "That’s the start of the debug round. The passing solution is held fixed while a small change breaks a public case. Candidates inspect the mismatch, tell the assistant what went wrong, and run the tests again after the repair.",
  },
  {
    title: "Does using fewer tokens earn a higher score?",
    answer:
      "The meter helps candidates plan what to ask next. The score awards points for prompt quality, how prompts improve, and the results of the build and debug tests.",
  },
  {
    title: "Can an evaluator see why points were awarded?",
    answer:
      "Yes. The scorecard connects rubric decisions to candidate prompts and test evidence. It flags uncertain prompt grades for a reviewer, who can adjust points and record the reason.",
  },
  {
    title: "Do I need an AI key to try ProofLoop?",
    answer:
      "You can open the practice challenge, write code, and run tests right away. For live AI assistance, add a Groq key in Provider settings if your assessment host hasn’t configured one.",
  },
];

export default function LandingPage() {
  return (
    <div className="public-site">
      <header className="studio-header studio-home-header studio-width">
        <Logo />
        <nav aria-label="Main navigation">
          <a href="#workflow">How it works</a>
          <a href="#scorecard">Scoring</a>
          <Link href="/games">Game modes</Link>
          <Link href="/labs">PromptProof Labs</Link>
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
              <span /> AI-assisted coding assessments
            </p>
            <h1 id="hero-heading">
              See how
              <br />
              developers <em>work.</em>
            </h1>
            <Image
              className="landing-spark"
              src="/doodles/spark.webp"
              width={104}
              height={68}
              alt=""
              unoptimized
            />
            <p className="hero-description">
              Assess how candidates guide AI, verify its code, and troubleshoot
              a bug under a real token budget.
            </p>
            <div className="landing-actions">
              <Link className="studio-btn accent" href="/assessments">
                Try an assessment <ArrowRight size={19} />
              </Link>
              <Link className="studio-btn quiet" href="/sign-up">
                Create a workspace <ArrowUpRight size={16} />
              </Link>
            </div>
            <div className="hero-meta">
              <span>
                <Check size={15} /> Public and hidden tests
              </span>
              <span>
                <Check size={15} /> Explainable prompt scoring
              </span>
            </div>
            <div className="landing-mobile-nav">
              <Link href="/games">Game modes <ArrowUpRight size={14} /></Link>
              <Link href="/labs">PromptProof Labs <ArrowUpRight size={14} /></Link>
            </div>
          </div>
          <figure
            className="assessment-preview"
            aria-label="Example candidate assessment showing a failing debug case and live token usage"
          >
            <div className="preview-circle circle-one" />
            <div className="preview-circle circle-two" />
            <div className="preview-circle circle-three" />
            <div className="preview-top">
              <span>
                <span className="preview-dot" /> Candidate workspace preview
              </span>
              <LayoutGrid size={16} />
            </div>
            <div className="preview-window">
              <div className="preview-window-top">
                <div className="preview-window-icon">
                  <CodeXml size={19} />
                </div>
                <span>Retry Scheduler</span>
                <span className="preview-status">
                  <i /> Debug phase
                </span>
              </div>
              <div className="preview-content">
                <div className="preview-title">
                  <div>
                    <p>PUBLIC TEST FEEDBACK</p>
                    <h2>Due now should return 0</h2>
                  </div>
                </div>
                <div className="preview-time">
                  <GitBranch size={14} /> Build passed <span>→</span> Regression
                  reproduced
                </div>
                <div className="preview-failure">
                  <span>
                    Expected <code>0</code>
                  </span>
                  <span>
                    Actual <code>None</code>
                  </span>
                </div>
                <div className="preview-prompt">
                  <MessageSquareText size={15} />
                  <p>
                    The adapter turns a valid zero into None. Preserve zero and
                    leave exhausted retries unchanged.
                  </p>
                </div>
                <div className="preview-budget">
                  <div>
                    <span>AI tokens used</span>
                    <strong>2,418 / 8,000</strong>
                  </div>
                  <div aria-hidden="true">
                    <i />
                  </div>
                </div>
              </div>
            </div>
            <div className="preview-ticket">
              <span className="ticket-icon">
                <Zap size={22} />
              </span>
              <div>
                <b>5,582 tokens remaining</b>
                <span>Shared across build and debug</span>
              </div>
            </div>
            <figcaption>Prompt → test → debug</figcaption>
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
              <h2 id="workflow-heading">From first prompt to final fix.</h2>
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
        <section
          className="studio-scoring"
          id="scorecard"
          aria-labelledby="scoring-heading"
        >
          <div>
            <p className="studio-kicker">
              <span /> The scorecard
            </p>
            <h2 id="scoring-heading">100 points. Four clear signals.</h2>
            <p>
              Groq generates code. Laya evaluates prompt evidence locally and
              flags uncertain judgments for review. Test points come from the
              isolated runner.
            </p>
          </div>
          <dl>
            {[
              ["Prompt quality", 40],
              ["Prompt improvement", 10],
              ["Build tests", 30],
              ["Debug tests", 20],
            ].map(([label, points]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{points}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section
          className="studio-perspective"
          aria-labelledby="perspective-heading"
        >
          <div className="perspective-copy">
            <p className="studio-kicker">
              <span /> Why we built it
            </p>
            <h2 id="perspective-heading">How engineers work with AI</h2>
            <p>
              Getting a draft is quick. The work is making the request precise,
              checking the edge cases, and explaining the fix when something
              goes wrong. Those are the decisions ProofLoop lets hiring teams
              see.
            </p>
          </div>
          <Image
            className="perspective-art"
            src="/doodles/workbench.webp"
            width={470}
            height={300}
            alt=""
            unoptimized
          />
        </section>
        <section className="landing-checkin">
          <div className="landing-checkin-icon">
            <CalendarDays size={27} />
          </div>
          <div>
            <p className="studio-kicker">New for hiring teams</p>
            <h2>Placement drives</h2>
            <p>
              Import an Excel roster, assign challenges from a pool, and open
              check-in for the entire batch on your schedule.
            </p>
          </div>
          <Link className="studio-btn dark" href="/workspace">
            Open hiring workspace <ArrowRight size={17} />
          </Link>
        </section>
        <section className="studio-faq" id="faq" aria-labelledby="faq-heading">
          <div className="faq-intro">
            <p className="studio-kicker">
              <span /> FAQ
            </p>
            <h2 id="faq-heading">A few good questions.</h2>
            <Image
              src="/doodles/bug.webp"
              width={138}
              height={112}
              alt=""
              unoptimized
            />
          </div>
          <div className="faq-list">
            {questions.map(({ title, answer, source }) => (
              <details key={title}>
                <summary>
                  {title}
                  <ChevronDown aria-hidden="true" size={19} />
                </summary>
                <p>
                  {answer}
                  {source && (
                    <>
                      {" "}
                      <a href={source.url} target="_blank" rel="noreferrer">
                        {source.label}{" "}
                        <ArrowUpRight aria-hidden="true" size={12} />
                      </a>
                    </>
                  )}
                </p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <StudioFooter />
    </div>
  );
}

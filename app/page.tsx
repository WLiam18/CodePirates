import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Flag,
  Heart,
} from "lucide-react";
import { Logo } from "../components/identity";
import { AssessmentMock } from "../components/home/assessment-mock";
import { AssessmentWalkthrough } from "../components/home/assessment-walkthrough";
import { HeroScene } from "../components/home/hero-scene";
import { HomeNav } from "../components/home/home-nav";
import { practiceLinks } from "../components/home/home-links";
import { ProofSprite } from "../components/home/proof-sprite";
import { SampleScorecard } from "../components/home/sample-scorecard";
import { sampleSteps } from "../components/home/sample-assessment";
import { HomeScrollMotion } from "../components/home/scroll-motion";
import "./home.css";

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
];

const reasons = [
  {
    title: "Write a precise prompt",
    description:
      "Give the assistant a clear goal, the inputs, and a result you can check.",
  },
  {
    title: "Check the edge cases",
    description:
      "Run the tests and look at boundary values before trusting the draft.",
  },
  {
    title: "Explain the fix",
    description:
      "Trace the failure, describe what broke, and ask for a focused repair.",
  },
];

const driveSteps = [
  {
    title: "Import a roster",
    description: "Upload an Excel file with candidate details.",
  },
  {
    title: "Assign challenges",
    description: "Choose a challenge pool for the batch.",
  },
  {
    title: "Candidates check in",
    description: "Open access at the scheduled time.",
  },
  {
    title: "Review scorecards",
    description: "See each candidate’s prompts and tests.",
  },
];

const practice = [
  {
    ...practiceLinks[1],
    icon: BookOpen,
    description:
      "Read illustrated guides to better prompts, debugging, and token budgets.",
  },
  {
    ...practiceLinks[0],
    icon: Flag,
    description:
      "Take a solo practice lap or race a friend to find the better prompt.",
  },
];

const footerLinks = [
  {
    heading: "Product",
    links: [
      { label: "How it works", href: "#workflow" },
      { label: "Scoring", href: "#scorecard" },
      { label: "Placement drives", href: "#placement-drives" },
    ],
  },
  {
    heading: "Practice",
    links: [
      ...practiceLinks,
      { label: "Sample assessment", href: "/assessments" },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "Hiring workspace", href: "/workspace" },
      { label: "Sign in", href: "/sign-in" },
      { label: "Candidate check-in", href: "/join" },
    ],
  },
];

export default function LandingPage() {
  return (
    <div className="public-site home-studio">
      <a className="home-skip" href="#home-main">
        Skip to content
      </a>
      <HomeNav />
      <main id="home-main" tabIndex={-1}>
        <HomeScrollMotion />
        <section className="home-hero" aria-labelledby="hero-heading">
          <div className="home-hero-stage">
            <HeroScene />
            <div className="home-hero-copy">
              <p className="home-eyebrow">AI-assisted coding assessments</p>
              <h1 id="hero-heading">
                See how <br />
                developers work.
              </h1>
              <p className="home-hero-lede">
                See how candidates prompt AI, test its code, and debug under a
                real token budget.
              </p>
              <div className="home-hero-actions">
                <Link className="studio-btn accent" href="/sign-up">
                  Create a workspace{" "}
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
                <Link className="studio-btn quiet" href="/assessments">
                  Try a sample assessment{" "}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
              <ul className="home-hero-chips" aria-label="Assessment features">
                {[
                  "Public + hidden tests",
                  "Live token budget",
                  "Explainable scoring",
                ].map((label) => (
                  <li key={label}>
                    <Check size={14} aria-hidden="true" /> {label}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="home-preview" data-home-preview inert>
            <AssessmentMock step={sampleSteps[1]} />
          </div>
        </section>

        <section
          className="home-width home-section home-why"
          aria-labelledby="why-heading"
        >
          <div className="home-heading" data-home-reveal>
            <h2 id="why-heading">How engineers work with AI</h2>
            <p>
              Getting a draft is quick. ProofLoop lets hiring teams see the
              decisions that follow.
            </p>
          </div>
          <ol className="home-reasons">
            {reasons.map(({ title, description }, index) => (
              <li
                key={title}
                data-home-reveal
                style={{ animationDelay: index * 70 + "ms" }}
              >
                <ProofSprite id="tile" />
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="home-width home-section"
          id="workflow"
          aria-labelledby="workflow-heading"
        >
          <div className="home-heading" data-home-reveal>
            <h2 id="workflow-heading">How it works</h2>
            <p>
              Walk through a prompt, the evidence from a test run, and the
              repair that follows.
            </p>
          </div>
          <AssessmentWalkthrough />
        </section>

        <section
          className="home-width home-section"
          id="scorecard"
          aria-labelledby="scoring-heading"
        >
          <div className="home-heading" data-home-reveal>
            <h2 id="scoring-heading">Scoring</h2>
            <p>
              See where the score came from. AI drafts code, a rubric grades
              prompts, and tests run in an isolated sandbox. Uncertain grades go
              to a human reviewer.
            </p>
          </div>
          <SampleScorecard />
          <p className="home-footnote">
            Code drafting uses Groq. Local prompt grading uses Laya when
            available.
          </p>
        </section>

        <section
          className="home-width home-section"
          id="placement-drives"
          aria-labelledby="placement-heading"
        >
          <div className="home-heading" data-home-reveal>
            <h2 id="placement-heading">Placement drives</h2>
            <p>
              Import an Excel roster, assign challenges from a pool, and
              schedule check-in for the batch.
            </p>
          </div>
          <ol className="home-drive-steps">
            {driveSteps.map(({ title, description }, index) => (
              <li
                key={title}
                data-home-reveal
                style={{ animationDelay: index * 70 + "ms" }}
              >
                <span aria-hidden="true">{index + 1}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <Link className="home-text-link" href="/workspace">
            Open hiring workspace <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>

        <section
          className="home-width home-section"
          aria-labelledby="practice-heading"
        >
          <div className="home-practice" data-home-reveal>
            <div className="home-practice-intro">
              <p className="home-eyebrow">For candidates</p>
              <h2 id="practice-heading">Get better at the work</h2>
              <p>Learn a technique, then put it to use in a prompt race.</p>
            </div>
            {practice.map(({ label, href, icon: Icon, description }) => (
              <Link className="home-practice-link" key={href} href={href}>
                <span>
                  <Icon size={19} aria-hidden="true" />
                  <strong>{label}</strong>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </span>
                <p>{description}</p>
              </Link>
            ))}
          </div>
          <p className="home-footnote">
            You can run sample tests right away. For live AI assistance, add an
            AI key in Provider settings if your host hasn’t configured one.{" "}
            <Link href="/labs/session-compaction">
              About AI context and tokens{" "}
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </p>
        </section>

        <section
          className="home-width home-section home-faq"
          id="faq"
          aria-labelledby="faq-heading"
        >
          <div className="home-heading" data-home-reveal>
            <h2 id="faq-heading">A few good questions</h2>
            <ProofSprite id="bug" />
          </div>
          <div className="home-faq-list">
            {questions.map(({ title, answer }) => (
              <details name="home-faq-answers" key={title}>
                <summary>
                  {title}
                  <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="home-width home-section"
          aria-labelledby="final-heading"
        >
          <div className="home-final" data-home-reveal>
            <span
              className="home-final-sprite home-final-start"
              aria-hidden="true"
            >
              <ProofSprite id="coin" />
              <ProofSprite id="tile" />
            </span>
            <div>
              <h2 id="final-heading">Run your first assessment</h2>
              <p>
                Give candidates a real task and see how they work through it.
              </p>
              <Link className="studio-btn accent" href="/sign-up">
                Create a workspace <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <span
              className="home-final-sprite home-final-end"
              aria-hidden="true"
            >
              <ProofSprite id="tile" />
              <ProofSprite id="bubble" />
            </span>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-width home-footer-main">
          <Logo />
          {footerLinks.map(({ heading, links }) => (
            <div key={heading}>
              <h2>{heading}</h2>
              <ul>
                {links.map(({ label, href }) => (
                  <li key={href}>
                    <Link href={href}>{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="home-width home-footer-credit">
          <Heart size={15} aria-hidden="true" /> Made with love at Hexaware by
          Team Codepirates
        </div>
      </footer>
    </div>
  );
}

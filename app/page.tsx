import Link from "next/link";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
} from "lucide-react";
import { Logo, StudioFooter } from "../components/identity";
import { AssessmentWalkthrough } from "../components/home/assessment-walkthrough";
import { ProofBuddy } from "../components/home/proof-buddy";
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
    title: "Is this like HackerRank’s Chakra?",
    answer:
      "HackerRank describes Chakra as an AI interviewer that can include hands-on coding tasks. ProofLoop focuses on a timed coding exercise with a shared token budget, a reproducible debugging round, and a scorecard hiring teams can trace back to the work.",
    source: {
      url: "https://support.hackerrank.com/articles/6908366644-introduction-to-ai-interviewer",
      label: "HackerRank’s Chakra guide",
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

const score = [
  ["Prompt quality", 40],
  ["Prompt improvement", 10],
  ["Build tests", 30],
  ["Debug tests", 20],
] as const;

export default function LandingPage() {
  return (
    <div className="public-site home-studio">
      <a className="home-skip" href="#home-main">
        Skip to content
      </a>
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
      <main id="home-main" className="studio-width">
        <HomeScrollMotion />
        <section className="home-hero" aria-labelledby="hero-heading">
          <div className="home-hero-copy">
            <h1 id="hero-heading">
              See how
              <br />
              developers work.
            </h1>
            <p>
              See how candidates prompt AI, test its code, and debug under a
              real token budget.
            </p>
            <div className="home-hero-actions">
              <Link className="studio-btn accent" href="/assessments">
                Try an assessment <ArrowRight size={18} />
              </Link>
              <Link className="studio-btn quiet" href="/sign-up">
                Create a workspace <ArrowUpRight size={16} />
              </Link>
            </div>
            <div className="landing-mobile-nav">
              <Link href="/games">
                Game modes <ArrowUpRight size={14} />
              </Link>
              <Link href="/labs">
                PromptProof Labs <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>
          <ProofBuddy />
        </section>

        <div className="home-hero-rail">
          <span>
            Public and hidden tests <i aria-hidden="true" /> Explainable prompt
            scoring
          </span>
          <a href="#workflow">
            See how it works <ArrowDown size={17} />
          </a>
        </div>

        <section
          className="home-workflow"
          id="workflow"
          aria-labelledby="workflow-heading"
          data-home-reveal
        >
          <header className="home-section-head">
            <h2 id="workflow-heading">Follow an assessment</h2>
            <p>
              Walk through a prompt, the evidence from a test run, and the
              repair that follows.
            </p>
          </header>
          <AssessmentWalkthrough />
        </section>

        <section
          className="home-scorecard"
          id="scorecard"
          aria-labelledby="scoring-heading"
          data-home-reveal
        >
          <div className="home-score-copy">
            <h2 id="scoring-heading">See where the score came from</h2>
            <p>
              Groq generates code. Laya evaluates prompt evidence locally and
              flags uncertain judgments for review. An isolated runner supplies
              the test results.
            </p>
          </div>
          <div className="home-score-sheet">
            <div className="home-score-total">
              <strong>100</strong>
              <span>points across four criteria</span>
            </div>
            <dl>
              {score.map(([label, points]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <span className="home-score-track" aria-hidden="true">
                      <i style={{ scale: String(points / 40) + " 1" }} />
                    </span>
                    <b>{points}</b>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section
          className="home-learn"
          aria-labelledby="home-learn-title"
          data-home-reveal
        >
          <header className="home-section-head">
            <h2 id="home-learn-title">Get better at the work</h2>
            <p>Learn a technique, then put it to use in a prompt race.</p>
          </header>
          <div className="home-learn-grid">
            <Link href="/labs" className="home-learn-link home-learn-labs">
              <Image
                src="/labs/notebook.webp"
                width={1080}
                height={720}
                alt=""
                unoptimized
              />
              <div>
                <h3>PromptProof Labs</h3>
                <p>
                  Read illustrated guides to better prompts, debugging, and
                  token budgets.
                </p>
              </div>
              <ArrowUpRight size={21} aria-hidden="true" />
            </Link>
            <Link href="/games" className="home-learn-link home-learn-race">
              <Image
                src="/game/solstice/course.webp"
                width={1200}
                height={765}
                alt=""
                unoptimized
              />
              <div>
                <h3>Prompt Circuit</h3>
                <p>
                  Take a solo practice lap or race a friend to find the better
                  prompt.
                </p>
              </div>
              <ArrowUpRight size={21} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section
          className="home-perspective"
          aria-labelledby="perspective-heading"
          data-home-reveal
        >
          <div>
            <h2 id="perspective-heading">How engineers work with AI</h2>
            <p>
              Getting a draft is quick. The work is making the request precise,
              checking the edge cases, and explaining the fix when something
              goes wrong. Those are the decisions ProofLoop lets hiring teams
              see.
            </p>
          </div>
          <Image
            src="/doodles/workbench.webp"
            width={470}
            height={300}
            alt=""
            unoptimized
          />
        </section>

        <section
          className="home-placement"
          aria-labelledby="home-placement-title"
        >
          <CalendarDays size={24} aria-hidden="true" />
          <div>
            <h2 id="home-placement-title">Placement drives</h2>
            <p>
              Import an Excel roster, assign challenges from a pool, and
              schedule check-in for the batch.
            </p>
          </div>
          <Link href="/workspace">
            Open hiring workspace <ArrowRight size={17} />
          </Link>
        </section>

        <section
          className="home-faq"
          id="faq"
          aria-labelledby="faq-heading"
          data-home-reveal
        >
          <div className="home-faq-heading">
            <h2 id="faq-heading">A few good questions</h2>
            <Image
              src="/doodles/bug.webp"
              width={138}
              height={112}
              alt=""
              unoptimized
            />
          </div>
          <div className="home-faq-list">
            {questions.map(({ title, answer, source }) => (
              <details key={title}>
                <summary>
                  {title} <ChevronDown aria-hidden="true" size={18} />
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

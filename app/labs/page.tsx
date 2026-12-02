import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Flag } from "lucide-react";
import { guides } from "./guides";
import { requireCandidatePage } from "../../lib/server-account";
import { WorkspacePending } from "../../components/workspace-pending";

export default async function LabsHome() {
  if (!(await requireCandidatePage("/labs"))) return <WorkspacePending />;
  return (
    <>
      <section className="labs-cover" aria-labelledby="labs-title">
        <div className="labs-cover-copy">
          <h1 id="labs-title">
            PromptProof
            <br /> Labs
          </h1>
          <p>
            Practical guides to writing better prompts, checking AI-generated
            code, and making each request count.
          </p>
          <Link className="labs-button" href="/labs/efficient-prompting">
            Start with prompting <ArrowRight size={17} />
          </Link>
        </div>
        <div className="labs-cover-art">
          <Image
            src="/labs/notebook.webp"
            alt=""
            width={810}
            height={540}
            priority
            unoptimized
          />
        </div>
      </section>
      <section className="labs-library" aria-labelledby="labs-guides">
        <h2 id="labs-guides">Explore the guides</h2>
        <ul className="labs-guide-grid">
          {guides.map((guide, index) => (
            <li key={guide.slug}>
              <Link href={"/labs/" + guide.slug} className="labs-guide-card">
                <div className="labs-guide-copy">
                  <h3>{guide.title}</h3>
                  <p>{guide.description}</p>
                </div>
                <Image
                  className="labs-card-doodle"
                  src={`/labs/guide-${index + 1}.webp`}
                  width={248}
                  height={248}
                  alt=""
                  unoptimized
                />
                <span className="labs-card-arrow" aria-hidden="true">
                  <ArrowUpRight size={19} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <aside className="labs-practice">
        <div className="labs-practice-icon">
          <Flag size={22} aria-hidden="true" />
        </div>
        <div>
          <strong>Practice picking the better prompt</strong>
          <p>
            Take a solo practice lap or challenge a friend in Prompt Circuit.
          </p>
        </div>
        <Link href="/games">
          Open Prompt Circuit <ArrowRight size={17} />
        </Link>
      </aside>
    </>
  );
}

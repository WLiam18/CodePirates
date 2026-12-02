import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronDown, Lightbulb } from "lucide-react";
import { guides, type Section } from "../guides";
import { requireCandidatePage } from "../../../lib/server-account";
import { WorkspacePending } from "../../../components/workspace-pending";

type GuidePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({
  params,
}: GuidePageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = guides.find((item) => item.slug === slug);
  return guide ? { title: guide.title, description: guide.description } : {};
}

function GuideSection({ section }: { section: Section }) {
  return (
    <section
      className="labs-article-section"
      id={section.id}
      aria-labelledby={section.id + "-title"}
    >
      <h2 id={section.id + "-title"}>{section.title}</h2>
      {section.paragraphs.map((text) => (
        <p key={text}>{text}</p>
      ))}
      {section.steps && (
        <dl className="labs-steps">
          {section.steps.map(({ title, text }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {section.examples && (
        <div className="labs-examples">
          {section.examples.map((example) => (
            <figure key={example.label}>
              <figcaption>{example.label}</figcaption>
              <blockquote>{example.text}</blockquote>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}

export default async function GuidePage({ params }: GuidePageProps) {
  const { slug } = await params;
  const index = guides.findIndex((item) => item.slug === slug);
  const guide = guides[index];
  if (!guide) notFound();
  if (!(await requireCandidatePage("/labs/" + guide.slug)))
    return <WorkspacePending />;
  const next = guides[index + 1];

  return (
    <>
      <Link className="labs-back" href="/labs">
        <ArrowLeft size={15} /> All guides
      </Link>
      <header className="labs-article-banner">
        <div>
          <h1>{guide.title}</h1>
          <p>{guide.introduction}</p>
        </div>
        <Image
          className="labs-banner-doodle"
          src={`/labs/guide-${index + 1}.webp`}
          width={248}
          height={248}
          alt=""
          loading="eager"
          unoptimized
        />
      </header>
      <div className="labs-reading">
        <aside className="labs-sidebar">
          <div className="labs-sidebar-inner">
            <nav aria-labelledby="labs-sections">
              <h2 id="labs-sections">On this page</h2>
              <ul>
                {guide.sections.map((section) => (
                  <li key={section.id}>
                    <a href={"#" + section.id}>{section.title}</a>
                  </li>
                ))}
                <li>
                  <a href="#quick-check">Quick check</a>
                </li>
              </ul>
            </nav>
            <nav aria-labelledby="labs-more">
              <h2 id="labs-more">All guides</h2>
              <ul>
                {guides.map((item) => (
                  <li key={item.slug}>
                    <Link
                      href={"/labs/" + item.slug}
                      aria-current={slug === item.slug ? "page" : undefined}
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </aside>
        <article className="labs-reading-body">
          {guide.sections.map((section) => (
            <GuideSection key={section.id} section={section} />
          ))}
          <aside
            className="labs-takeaway"
            aria-labelledby="labs-takeaway-title"
          >
            <Lightbulb size={21} aria-hidden="true" />
            <div>
              <h2 id="labs-takeaway-title">Take it into practice</h2>
              <p>{guide.takeaway}</p>
            </div>
          </aside>
          <section
            className="labs-quick-check"
            id="quick-check"
            aria-labelledby="quick-check-title"
          >
            <h2 id="quick-check-title">Quick check</h2>
            <p>{guide.check.question}</p>
            <details>
              <summary>
                Reveal the answer <ChevronDown size={16} />
              </summary>
              <p>{guide.check.answer}</p>
            </details>
          </section>
          <div className="labs-reading-next">
            {next ? (
              <Link className="labs-next-link" href={"/labs/" + next.slug}>
                <span>
                  <small>Next guide</small>
                  <strong>{next.title}</strong>
                </span>
                <ArrowRight size={18} />
              </Link>
            ) : (
              <Link className="labs-button" href="/assessments">
                Put it into practice <ArrowRight size={18} />
              </Link>
            )}
          </div>
        </article>
      </div>
    </>
  );
}

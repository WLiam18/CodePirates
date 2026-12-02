import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "../../components/identity";
import "./labs.css";

export const metadata: Metadata = {
  title: {
    default: "PromptProof Labs | ProofLoop",
    template: "%s | PromptProof Labs",
  },
  description:
    "Practical guides to prompting, session compaction, debugging, code verification, and token budgets.",
  robots: { index: false, follow: false },
};

export default function LabsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="labs-site">
      <a className="labs-skip" href="#labs-main">
        Skip to content
      </a>
      <header className="labs-nav labs-width">
        <Logo />
        <Link className="labs-nav-title" href="/labs">
          Labs
        </Link>
        <Link className="labs-nav-action" href="/workspace?view=candidate">
          My assessments <ArrowUpRight size={15} />
        </Link>
      </header>
      <main id="labs-main" className="labs-width">
        {children}
      </main>
      <footer className="labs-footer labs-width">
        <Link href="/labs">PromptProof Labs</Link>
        <Link href="/games">
          Prompt Circuit <ArrowUpRight size={14} />
        </Link>
        <Link href="/">
          ProofLoop home <ArrowUpRight size={14} />
        </Link>
      </footer>
    </div>
  );
}

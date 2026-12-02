import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Logo } from "../components/identity";

export default function NotFound() {
  return (
    <div className="public-site missing-page">
      <header className="studio-width missing-header">
        <Logo />
      </header>
      <main className="studio-width missing-main">
        <div className="missing-copy">
          <p className="missing-code">404 · Page not found</p>
          <h1>Well, that’s a bug.</h1>
          <p>The page wandered off. Our debugger is following the crumbs.</p>
          <div className="missing-actions">
            <Link className="studio-btn accent" href="/">
              Back to home <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="studio-btn quiet" href="/assessments">
              Browse assessments <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="missing-art" aria-hidden="true">
          <div className="missing-trail" />
          <div className="missing-digits">
            <span>4</span>
            <Image
              className="missing-bug"
              src="/doodles/bug.webp"
              width={276}
              height={224}
              alt=""
              loading="eager"
              unoptimized
            />
            <span>4</span>
          </div>
        </div>
      </main>
    </div>
  );
}

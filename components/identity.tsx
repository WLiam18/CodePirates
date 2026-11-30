import Link from "next/link";
import { ArrowUpRight, Heart } from "lucide-react";

export function Logo() {
  return (
    <Link className="studio-logo" href="/" aria-label="ProofLoop home">
      <span className="studio-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>
        ProofLoop<span className="logo-period">.</span>
      </span>
    </Link>
  );
}

export function StudioFooter() {
  return (
    <footer className="studio-footer studio-width">
      <Logo />
      <span className="studio-credit">
        <Heart size={15} aria-hidden="true" /> Made with love at Hexaware by
        Team Codepirates
      </span>
      <Link href="/join">
        Candidate check-in <ArrowUpRight size={15} />
      </Link>
    </footer>
  );
}

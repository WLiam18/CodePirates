"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "../identity";

const sections = [
  { id: "workflow", label: "How it works" },
  { id: "scorecard", label: "Scoring" },
  { id: "candidate-practice", label: "Practice" },
];

export function HomeNav() {
  const [active, setActive] = useState("");

  useEffect(() => {
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        setActive(sections.find(({ id }) => visible.has(id))?.id ?? "");
      },
      { rootMargin: "-19% 0px -62% 0px" },
    );

    for (const { id } of sections) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <header className="home-nav-shell">
      <nav className="home-nav home-width" aria-label="Main navigation">
        <Logo />
        <div className="home-nav-sections">
          {sections.map(({ id, label }) => (
            <a
              href={"#" + id}
              aria-current={active === id ? "location" : undefined}
              key={id}
            >
              {label}
            </a>
          ))}
        </div>
        <Link className="home-nav-checkin" href="/join">
          Candidate check-in
        </Link>
        <div className="home-nav-account">
          <Link className="home-nav-signin" href="/sign-in">
            Sign in
          </Link>
          <Link className="studio-btn dark" href="/sign-up">
            Get started <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </header>
  );
}

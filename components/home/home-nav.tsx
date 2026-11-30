"use client";

import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Logo } from "../identity";
import { practiceLinks } from "./home-links";

const sections = [
  { id: "workflow", label: "How it works" },
  { id: "scorecard", label: "Scoring" },
];

export function HomeNav() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  const dropdown = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !dropdown.current?.contains(event.target)
      )
        setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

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
          <div
            className="home-nav-dropdown"
            ref={dropdown}
            onBlur={(event) => {
              if (
                event.relatedTarget &&
                !event.currentTarget.contains(event.relatedTarget)
              )
                setOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && open) {
                event.preventDefault();
                setOpen(false);
                trigger.current?.focus();
              }
            }}
          >
            <button
              ref={trigger}
              type="button"
              aria-expanded={open}
              aria-controls="home-practice-menu"
              onClick={() => setOpen(!open)}
            >
              Practice <ChevronDown size={15} aria-hidden="true" />
            </button>
            <ul id="home-practice-menu" hidden={!open}>
              {practiceLinks.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} onClick={() => setOpen(false)}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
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

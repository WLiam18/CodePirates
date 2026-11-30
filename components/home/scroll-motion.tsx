"use client";

import { useEffect } from "react";

export function HomeScrollMotion() {
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.arrived = "true";
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.15 },
    );
    document
      .querySelectorAll<HTMLElement>("[data-home-reveal]")
      .forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  return null;
}

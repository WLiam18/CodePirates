"use client";

import { useEffect } from "react";

export function HomeScrollMotion() {
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    let observer: IntersectionObserver | undefined;
    let frame = 0;
    const total = document.querySelector<HTMLElement>("[data-score-total]");
    const scorecard = total?.closest("[data-score-card]");
    const finalTotal = Number(total?.textContent ?? 0);

    function stop() {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      if (total) total.textContent = String(finalTotal);
    }

    function connect() {
      stop();
      if (!motion.matches) return;

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target.hasAttribute("data-home-preview")) {
              entry.target.toggleAttribute(
                "data-preview-visible",
                entry.isIntersecting,
              );
              continue;
            }
            if (
              entry.target === scorecard &&
              !entry.isIntersecting &&
              entry.target.hasAttribute("data-arrived")
            ) {
              observer?.unobserve(entry.target);
              cancelAnimationFrame(frame);
              if (total) total.textContent = String(finalTotal);
              entry.target.setAttribute("data-score-settled", "");
            }
            if (!entry.isIntersecting) continue;
            if (entry.target !== scorecard) observer?.unobserve(entry.target);
            if (entry.target.hasAttribute("data-arrived")) continue;
            entry.target.setAttribute("data-arrived", "");
            if (entry.target !== scorecard || !total) continue;
            const start = performance.now();
            function tick(now: number) {
              if (!total) return;
              const progress = Math.min((now - start) / 720, 1);
              total.textContent = String(
                Math.round(finalTotal * (1 - (1 - progress) ** 3)),
              );
              if (progress < 1) frame = requestAnimationFrame(tick);
              else {
                entry.target.setAttribute("data-score-settled", "");
                observer?.unobserve(entry.target);
              }
            }
            frame = requestAnimationFrame(tick);
          }
        },
        { threshold: 0.08 },
      );

      document
        .querySelectorAll(
          "[data-home-reveal], [data-score-card], [data-home-preview]",
        )
        .forEach((element) => observer?.observe(element));
    }

    connect();
    motion.addEventListener("change", connect);
    return () => {
      stop();
      motion.removeEventListener("change", connect);
    };
  }, []);

  return null;
}

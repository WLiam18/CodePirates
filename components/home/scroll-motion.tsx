"use client";

import { useEffect } from "react";

const scoreDuration = 2000;

export function HomeScrollMotion() {
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const scorecard = document.querySelector("[data-score-card]");
    const total = scorecard?.querySelector<HTMLElement>("[data-score-total]");
    const bar = scorecard?.querySelector<HTMLElement>(".home-score-bar");
    const finalTotal = Number(total?.textContent ?? 0);
    let observer: IntersectionObserver | undefined;
    let frame = 0;
    let scorePlayed = false;

    function finishScore() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (total) total.textContent = String(finalTotal);
      bar?.style.removeProperty("scale");
    }

    function animateScore(card: Element) {
      if (!total || !bar) return;
      scorePlayed = true;
      let start: number | undefined;

      const tick = (now: number) => {
        start ??= now;
        const time = Math.min((now - start) / scoreDuration, 1);
        if (time === 1) {
          finishScore();
          observer?.unobserve(card);
          return;
        }
        const progress = time * time * (3 - 2 * time);
        const value = String(Math.floor(finalTotal * progress));
        if (total.textContent !== value) total.textContent = value;
        bar.style.scale = progress + " 1";
        frame = requestAnimationFrame(tick);
      };

      tick(performance.now());
    }

    function stop() {
      observer?.disconnect();
      finishScore();
    }

    function connect() {
      stop();
      if (!motion.matches) return;

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.target === scorecard) {
              if (entry.isIntersecting && !scorePlayed) {
                animateScore(entry.target);
              } else if (!entry.isIntersecting && scorePlayed) {
                finishScore();
                observer?.unobserve(entry.target);
              }
            } else if (entry.isIntersecting) {
              entry.target.setAttribute("data-arrived", "");
              observer?.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.08 },
      );

      for (const element of document.querySelectorAll(
        "[data-home-reveal]:not([data-arrived])",
      )) {
        observer.observe(element);
      }
      if (scorecard && !scorePlayed) observer.observe(scorecard);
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

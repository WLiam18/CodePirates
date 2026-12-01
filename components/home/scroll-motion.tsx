"use client";

import { useEffect } from "react";

const scoreDuration = 1300;

export function HomeScrollMotion() {
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const scorecard = document.querySelector("[data-score-card]");
    const total = scorecard?.querySelector<HTMLElement>("[data-score-total]");
    const bar = scorecard?.querySelector<HTMLElement>(".home-score-bar");
    const finalTotal = Number(total?.textContent ?? 0);
    let observer: IntersectionObserver | undefined;
    let scoreAnimation: Animation | undefined;
    let frame = 0;
    let scorePlayed = false;

    function finishScore() {
      cancelAnimationFrame(frame);
      frame = 0;
      scoreAnimation?.cancel();
      scoreAnimation = undefined;
      if (total) total.textContent = String(finalTotal);
    }

    function animateScore(card: Element) {
      if (!total || !bar) return;
      scorePlayed = true;
      if (typeof bar.animate !== "function") {
        observer?.unobserve(card);
        return;
      }

      const animation = bar.animate(
        [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
        {
          duration: scoreDuration,
          easing: "cubic-bezier(0.22, 0.31, 0.7, 0.87)",
          fill: "both",
        },
      );
      scoreAnimation = animation;

      const tick = () => {
        if (animation.playState === "finished") {
          finishScore();
          observer?.unobserve(card);
          return;
        }
        const progress = animation.effect?.getComputedTiming().progress ?? 0;
        const value = String(Math.floor(finalTotal * progress));
        if (total.textContent !== value) total.textContent = value;
        frame = requestAnimationFrame(tick);
      };

      tick();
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

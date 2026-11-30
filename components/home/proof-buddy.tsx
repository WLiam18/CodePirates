"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const BuddyCanvas = dynamic(() => import("./proof-buddy-canvas"), {
  ssr: false,
});

export function ProofBuddy() {
  const [allowMotion, setAllowMotion] = useState(false);
  const [status, setStatus] = useState<"waiting" | "ready" | "fallback">(
    "waiting",
  );
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (preference.matches) setStatus("waiting");
      setAllowMotion(!preference.matches);
    };
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  const ready = useCallback(() => setStatus("ready"), []);
  const fallback = useCallback(() => setStatus("fallback"), []);
  const showModel = allowMotion && status !== "fallback";

  return (
    <figure
      className="home-buddy"
      aria-labelledby="home-buddy-label"
      data-render={showModel ? status : "poster"}
      data-paused={!playing || !showModel || undefined}
    >
      <div className="home-buddy-field">
        <div className="home-buddy-trace" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="home-buddy-halo" aria-hidden="true" />
        <Image
          className="home-buddy-poster"
          src="/home/proof-buddy.webp"
          width={1080}
          height={945}
          priority
          unoptimized
          alt="ProofLoop's lavender test buddy holding a checkmark tile"
        />
        {showModel && (
          <BuddyCanvas
            playing={playing}
            onReady={ready}
            onFallback={fallback}
          />
        )}
      </div>
      <figcaption className="home-buddy-caption">
        <span id="home-buddy-label" className="home-buddy-label">
          <span aria-hidden="true" /> ProofLoop’s test buddy
        </span>
        {showModel && status === "ready" && (
          <button
            type="button"
            className="home-motion-button"
            aria-label={
              playing ? "Pause mascot motion" : "Resume mascot motion"
            }
            onClick={() => setPlaying((previous) => !previous)}
          >
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
        )}
      </figcaption>
    </figure>
  );
}

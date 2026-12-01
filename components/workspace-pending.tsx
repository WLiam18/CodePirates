"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./identity";

export function WorkspacePending() {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);
  const waiting = attempts < 5;

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => {
      router.refresh();
      setAttempts((count) => count + 1);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [attempts, router, waiting]);

  return (
    <main className="studio-width dash-loading">
      <Logo />
      <h1>{waiting ? "Opening your workspace…" : "Workspace unavailable"}</h1>
      <p role="status">The server may still be starting.</p>
      <button
        className="studio-btn quiet"
        type="button"
        onClick={() => {
          setAttempts(0);
          router.refresh();
        }}
      >
        Retry
      </button>
    </main>
  );
}

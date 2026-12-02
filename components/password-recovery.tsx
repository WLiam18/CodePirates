"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "./identity";
import { DoodleLoading } from "./doodle-loading";
import { requestWhenReady } from "./types";
import { ErrorBox } from "./ui";

export function PasswordRecovery({ reset = false }: { reset?: boolean }) {
  const [token, setToken] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setReady(true);
    if (!reset) return;
    const value = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    setToken(value?.length === 43 ? value : "");
  }, [reset]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError("");
    if (reset && fields.get("password") !== fields.get("confirm")) {
      setError("Enter the same password in both fields.");
      return;
    }
    setBusy(true);
    try {
      await requestWhenReady(
        reset ? "/account/password/reset" : "/account/password/forgot",
        {
          method: "POST",
          data: reset
            ? { token, password: fields.get("password") }
            : { email: fields.get("email") },
        },
      );
      if (reset) location.replace("/workspace");
      else setRequested(true);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="public-site recovery-page">
      <header className="studio-width recovery-header">
        <Logo />
        <Link href="/sign-in" className="portal-back">
          <ArrowLeft size={15} /> Sign in
        </Link>
      </header>
      <section className="portal-form recovery-form">
        <div className="portal-icon">
          <ShieldCheck size={23} aria-hidden="true" />
        </div>
        <h1>{reset ? "Choose a new password" : "Reset your password"}</h1>
        {requested ? (
          <p role="status">
            If this address has a ProofLoop account and can receive our email, a
            reset link is on its way.
          </p>
        ) : reset && token === "" ? (
          <p>
            This reset link is unavailable.{" "}
            <Link href="/forgot-password">Request a new link</Link>.
          </p>
        ) : (
          <form method="post" onSubmit={submit}>
            {reset ? (
              <>
                <label htmlFor="reset-password">New password</label>
                <input
                  id="reset-password"
                  type="password"
                  name="password"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
                <label htmlFor="reset-confirm">Confirm password</label>
                <input
                  id="reset-confirm"
                  type="password"
                  name="confirm"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
                <small>Use at least 12 characters.</small>
              </>
            ) : (
              <>
                <label htmlFor="forgot-email">Email</label>
                <input
                  id="forgot-email"
                  type="email"
                  name="email"
                  maxLength={254}
                  autoComplete="email"
                  required
                />
              </>
            )}
            <ErrorBox error={error} />
            {busy && (
              <DoodleLoading
                label={
                  reset
                    ? "Saving your new password…"
                    : "Requesting a reset link…"
                }
              />
            )}
            <button
              className="studio-btn accent portal-submit"
              disabled={busy || !ready || (reset && !token)}
            >
              {busy
                ? "Please wait…"
                : reset
                  ? "Set password"
                  : "Email a reset link"}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

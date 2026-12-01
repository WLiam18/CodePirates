import { Sandbox } from "@vercel/sandbox";

const port = 8765;
const sandboxName = "proofloop-assessment-api";
const sandboxRegion = "bom1";
const repository = "https://github.com/WLiam18/CodePirates.git";

const bootCommand =
  "set -euo pipefail; " +
  "root=/vercel/sandbox/proofloop; " +
  'if [ ! -d "$root/.git" ]; then git init -q "$root"; git -C "$root" remote add origin "$PROOFLOOP_REPOSITORY"; fi; ' +
  'if [ "$(git -C "$root" rev-parse --verify HEAD 2>/dev/null || true)" != "$PROOFLOOP_RELEASE" ]; then ' +
  'git -C "$root" fetch --quiet --depth 1 origin "$PROOFLOOP_RELEASE"; git -C "$root" checkout --quiet --detach FETCH_HEAD; fi; ' +
  'cd "$root"; exec bash scripts/vercel-sandbox-api.sh';

type Host = { baseUrl: string; token?: string };
let starting: Promise<Host> | undefined;
let cached: Host | undefined;

async function ensureSandbox(release: string, token: string): Promise<Host> {
  const options = {
    name: sandboxName,
    region: sandboxRegion,
    persistent: true,
    ports: [port],
    resources: { vcpus: 1 },
    timeout: 15 * 60 * 1000,
  };
  let sandbox = await Sandbox.getOrCreate(options);
  if (sandbox.region !== sandboxRegion) {
    await sandbox.update({ region: sandboxRegion });
    await sandbox.stop();
    sandbox = await Sandbox.getOrCreate(options);
  }
  let baseUrl = sandbox.domain(port);
  const probe = await fetch(baseUrl + "/health", {
    headers: { "X-ProofLoop-Proxy": token },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(3500),
  }).catch(() => undefined);
  const current = probe?.ok
    ? await probe.json().catch(() => undefined)
    : undefined;
  if (current?.release && current.release !== release) {
    await sandbox.stop();
    sandbox = await Sandbox.getOrCreate(options);
    baseUrl = sandbox.domain(port);
  }
  if (current?.release !== release) {
    await sandbox.runCommand({
      cmd: "flock",
      args: ["-n", "/tmp/proofloop-api.lock", "bash", "-c", bootCommand],
      env: {
        PROOFLOOP_REPOSITORY: repository,
        PROOFLOOP_RELEASE: release,
        PROOFLOOP_PROXY_TOKEN: token,
        PROOFLOOP_RUNNER_URL:
          "https://" +
          (process.env.VERCEL_PROJECT_PRODUCTION_URL ||
            "proofloop-assessments.vercel.app") +
          "/api/runner",
        ADMIN_ACCESS_KEY: process.env.ADMIN_ACCESS_KEY || "",
        EVALUATOR_ACCESS_KEY: process.env.EVALUATOR_ACCESS_KEY || "",
        GROQ_API_KEY: process.env.GROQ_API_KEY || "",
        DATABASE_URL: process.env.DATABASE_URL || "",
        PROOFLOOP_DATABASE_FALLBACKS: process.env.PROOFLOOP_DATABASE_FALLBACKS || "",
        PROOFLOOP_IMPORT_SQLITE: process.env.PROOFLOOP_IMPORT_SQLITE || "",
        PROOFLOOP_APP_ORIGIN:
          process.env.PROOFLOOP_APP_ORIGIN ||
          "https://proofloop-assessments.vercel.app",
        PROOFLOOP_CRON_SECRET: process.env.PROOFLOOP_CRON_SECRET || "",
        GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
        GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
        RESEND_API_KEY: process.env.RESEND_API_KEY || "",
        RESEND_FROM: process.env.RESEND_FROM || "",
        RESEND_TEST_RECIPIENT: process.env.RESEND_TEST_RECIPIENT || "",
        PROOFLOOP_EMAIL_TIMEZONE:
          process.env.PROOFLOOP_EMAIL_TIMEZONE || "Asia/Kolkata",
      },
      detached: true,
    });
  }
  return { baseUrl, token };
}

export function clearAssessmentHost() {
  cached = undefined;
}

export async function assessmentHost(): Promise<Host> {
  if (process.env.ASSESSMENT_API_URL) {
    return { baseUrl: process.env.ASSESSMENT_API_URL };
  }

  if (process.env.PROOFLOOP_VERCEL_SANDBOX !== "1") {
    return { baseUrl: "http://127.0.0.1:8765" };
  }

  const release =
    process.env.PROOFLOOP_SOURCE_SHA || process.env.VERCEL_GIT_COMMIT_SHA;
  const token = process.env.PROOFLOOP_PROXY_TOKEN;
  if (!release || !/^[a-f0-9]{40}$/.test(release) || !token) {
    throw new Error("Missing a backend release or proxy credential");
  }
  if (cached) return cached;
  starting ??= ensureSandbox(release, token)
    .then((host) => (cached = host))
    .finally(() => {
      starting = undefined;
    });
  return starting;
}

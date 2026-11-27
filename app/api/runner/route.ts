import { timingSafeEqual } from "node:crypto";
import { Sandbox } from "@vercel/sandbox";
import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 45;

const command = `
output=$(mktemp)
trap 'rm -f "$output"' EXIT
timeout --kill-after=1s 6s prlimit --cpu=2 --fsize=8192 \
  -- "$@" > "$output" 2>&1
status=$?
head -c 4097 "$output"
exit "$status"
`;

function authorized(request: NextRequest) {
  const expected = Buffer.from(process.env.PROOFLOOP_PROXY_TOKEN || "");
  const received = Buffer.from(request.headers.get("X-ProofLoop-Proxy") || "");
  return (
    expected.length > 0 &&
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return new Response(null, { status: 403 });

  const data: unknown = await request.json().catch(() => null);
  if (
    !data ||
    typeof data !== "object" ||
    !("program" in data) ||
    !("language" in data) ||
    typeof data.program !== "string" ||
    data.program.length > 120000 ||
    (data.language !== "python" && data.language !== "javascript")
  ) {
    return NextResponse.json({ error: "Invalid test input" }, { status: 400 });
  }

  let sandbox: Sandbox | undefined;
  let stage = "create";
  try {
    sandbox = await Sandbox.create({
      persistent: false,
      networkPolicy: "deny-all",
      timeout: 25_000,
      resources: { vcpus: 1 },
    });
    stage = "write";
    const file = data.language === "python" ? "solution.py" : "solution.js";
    await sandbox.writeFiles([
      { path: file, content: Buffer.from(data.program) },
    ]);
    const args =
      data.language === "python"
        ? ["python3", "-I", "-B", file]
        : ["node", "--max-old-space-size=96", file];
    stage = "execution";
    const result = await sandbox.runCommand({
      cmd: "bash",
      args: ["-c", command, "proofloop", ...args],
      cwd: sandbox.cwd,
    });
    stage = "read";
    const stdout = await result.stdout();
    const error =
      stdout.length > 4096
        ? "Output limit exceeded"
        : result.exitCode === 124 || result.exitCode === 137
          ? "Time limit exceeded"
          : result.exitCode !== 0
            ? stdout.trim().slice(-500) || "Execution stopped"
            : null;
    return NextResponse.json({ output: error ? "" : stdout, error });
  } catch (error) {
    console.error(
      "Isolated runner request failed",
      stage,
      error instanceof Error ? error.name : "unknown",
    );
    return NextResponse.json(
      { error: "Isolated runner unavailable" },
      { status: 503 },
    );
  } finally {
    await sandbox?.stop().catch(() => {});
  }
}

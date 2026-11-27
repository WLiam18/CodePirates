import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

const env = { ...process.env };
env.ASSESSMENT_API_URL ||= "http://127.0.0.1:8765";
const backend =
  env.PROOFLOOP_EXTERNAL_API === "1"
    ? null
    : spawn(
        env.PYTHON ||
          (existsSync(".venv/bin/python") ? ".venv/bin/python" : "python"),
        [
          "-m",
          "uvicorn",
          "api.main:app",
          "--host",
          "127.0.0.1",
          "--port",
          "8765",
          ...(existsSync(env.PROOFLOOP_ENV_FILE || ".env")
            ? ["--env-file", env.PROOFLOOP_ENV_FILE || ".env"]
            : []),
        ],
        { stdio: "inherit", env },
      );
const flags = process.argv
  .slice(2)
  .filter((flag) => flag !== "--strictPort")
  .map((flag) => (flag === "--host" ? "--hostname" : flag));
if (!flags.includes("--hostname") && !flags.includes("-H"))
  flags.push("--hostname", "0.0.0.0");
const web = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", ...flags],
  { stdio: "inherit", env },
);
const stop = () => {
  web.kill();
  backend?.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
web.on("exit", (code) => {
  backend?.kill();
  process.exitCode = code ?? 0;
});
backend?.on("exit", (code) => {
  if (code) {
    web.kill();
    process.exitCode = code;
  }
});

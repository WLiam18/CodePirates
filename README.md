# CodePirates

## ProofLoop Assessment Studio

ProofLoop runs timed AI-assisted coding assessments. Candidates inspect live Groq proposals, exercise them against public tests, submit for hidden evaluation, then independently repair a deterministic regression. Evaluators can inspect how each prompt, code revision, and test contributed to the score and export the results as an Excel workbook.

### Run locally

Requires Node.js 22 or later, Python 3.12, and a running Docker daemon.

```sh
cp .env.example .env
python -m venv .venv
. .venv/bin/activate
python -m pip install --index-url https://download.pytorch.org/whl/cpu 'torch==2.8.0+cpu'
python -m pip install -r requirements.txt -r requirements-laya.txt
python -m api.preload
docker pull python:3.12-alpine
docker pull node:22-alpine
npm ci
python -m api.seed
npm run dev
```

Set different random values for `ADMIN_ACCESS_KEY` and `EVALUATOR_ACCESS_KEY` in `.env`. Set `GROQ_API_KEY` there for a host-managed key, or enter a candidate key in **Provider settings**. Candidate keys stay in browser session storage and go to Groq via the assessment server. They are never written to assessment records. The Groq default is `openai/gpt-oss-120b`. Groq applies account-wide quotas and may return rate-limit errors during bursts.

Open http://localhost:3000 to create an organization workspace or try a timed practice assessment. The seed command adds five labeled synthetic scorecards using actual sandbox results and illustrative prompt and usage receipts. Open `/practice?mode=legacy` with the configured access keys to review them.

### Placement drives

1. Create a workspace as an administrator. Use **Team access** to generate one-time evaluator invitations. Evaluators can review and export scorecards for their workspace.
2. Open **Placement drives** and create a drive. Upload an Excel workbook with `Name` and `Email` headers in its first row. `Department` and `Candidate ID` are optional. The workspace provides a downloadable template.
3. Select a published challenge pool and schedule the check-in window. The server freezes the challenge versions and assigns one randomly shuffled challenge to each candidate, balanced across the pool.
4. Export the invitation spreadsheet or open an individual invite to download its QR code. Share each candidate's code or link privately. Candidates can start or resume only inside the scheduled window, and every attempt ends by closing time.

### Assessment sequence

1. Validate and publish a challenge containing at least one public case, one hidden case, and one public debug case. Publishing checks the reference and requires a reproducible regression on a public case. Existing candidate sessions keep their published challenge snapshot.
2. Prompt the assistant, review the code diff, and apply the proposal. Run public cases and attach a specific failure to any refinement prompt. Drafts save to the server. The same browser tab can resume after refresh.
3. Check submission against all tests. A full pass freezes the build revision and injects the configured regression into the editable postprocessor. The debug suite includes regression and ordinary behavior checks.
4. Repair the regression independently and submit. The evaluator can inspect both checkpoints, adjustment history, test results, and token receipts.

### Scoring and token accounting

Laya is installed via `pip install laya` and runs the `convaiinnovations/laya` decision checkpoint locally by default. It grades anchored criteria for Prompt Quality (40) and Prompt Improvement (10). Unavailable or low-confidence decisions use a visible provisional rule-based score and flag evaluator review. Evaluator adjustments record their reason and original points. Weighted test pass fractions determine Build Tests (30) and Debug Tests (20).

The original prompt transcript and code revisions remain in storage. The compact model context includes canonical instructions, current code, attached public evidence, recent turns with concise diffs, and a rolling checkpoint of prior requirements and failures. Preflight counts are estimates. Usage receipts and the cumulative meter use Groq-reported input and completion tokens. The gap between full-history and compact estimates is input context avoided. A session can continue editing and testing after AI budget exhaustion.

### Hosting

Deploy the Next.js app from the repository root and set `ASSESSMENT_API_URL` to the HTTPS URL of the FastAPI service. Build the API with `Dockerfile.api` on a host with enough memory for the local Laya model. The image preloads Laya and the default Groq model tokenizer. Use managed PostgreSQL via `DATABASE_URL` and inject access keys and the optional shared Groq key through the hosting provider's secret settings.

For a shared deployment, configure a separately isolated Judge0 service using `JUDGE0_URL` and `JUDGE0_TOKEN`. Configure Judge0 to allow synchronous result reads, disable execution networking, and restrict inbound access to the assessment backend. The API sets per-execution resource limits. The Docker CLI fallback is for local development. Hosted deployments should never mount a Docker socket into the assessment API. Use new privately authored hidden cases for real hiring assessments, since the starter catalog is public source code.

For CI-style verification using real Docker test execution, run `TEST_DOCKER=1 python -m unittest discover -s tests -v`. Run `npm run build` to validate the production frontend.

### Vercel Hobby demo

The hosted demo deploys Next.js to Vercel and runs the Python API in a named Vercel Sandbox. Each code test runs in a
fresh Vercel Sandbox with networking disabled. The frontend authenticates its requests
to the API with a server-only proxy credential. The Sandbox stores demo data
and model assets on its snapshotted filesystem. Sandbox time, storage, and
traffic are subject to the team's free-tier limits and users may see a startup
delay when the Sandbox wakes. Use the external API, database, and runner
configuration above for production data.

Set `PROOFLOOP_VERCEL_SANDBOX=1`, `PROOFLOOP_PROXY_TOKEN`,
`ADMIN_ACCESS_KEY`, and `EVALUATOR_ACCESS_KEY` as server environment variables.
If deploying via uploaded files, set `PROOFLOOP_SOURCE_SHA` to the commit
published on GitHub for the backend to fetch. Git-connected builds use
`VERCEL_GIT_COMMIT_SHA`. The deployment uses its Vercel OIDC identity for Sandbox
access. For a shared demo, leave `GROQ_API_KEY` empty so each candidate uses
their own Groq credential in Provider settings.

# Run ProofLoop outside Vercel

ProofLoop runs as two application containers and two infrastructure dependencies. The Next.js container serves the UI and proxies `/api` to the private FastAPI container using a server-only shared token. FastAPI runs the assessment, race, grading, and email workers. It stores state in PostgreSQL and sends candidate code to a separately isolated Judge0 service.

The public demo uses Vercel for the web app, API and race Sandboxes, and code execution. The container deployment uses the same application without Vercel OIDC, named Sandboxes, or the sandbox runner route. It can use a standard PostgreSQL database and the API's built-in workers without Supabase's Vault or scheduler.

## Start with Docker Compose

1. Provision PostgreSQL and a separate Judge0 deployment. Give the API database role ownership of a dedicated `proofloop` schema and set its `search_path` to that schema. The API initializes its tables at startup. Use a direct or session-mode PostgreSQL connection so the race relay can receive notifications. Use verified TLS for managed database connections.
2. Configure Judge0 with a private endpoint, authentication, `ENABLE_WAIT_RESULT=true`, `ALLOW_ENABLE_NETWORK=false`, and `ENABLE_NETWORK=false`. Confirm the available Python and JavaScript runtime IDs and set `JUDGE0_PY_ID` and `JUDGE0_JS_ID` accordingly. Keep its execution hosts and credentials separate from the API, its database, and the frontend. The API container needs no Docker socket.
3. Copy `.env.example` to `.env.portable`. Set `DATABASE_URL`, `JUDGE0_URL`, `JUDGE0_TOKEN`, `PROOFLOOP_APP_ORIGIN`, and a newly generated `PROOFLOOP_PROXY_TOKEN`. Add the Groq, Google OAuth, and mail credentials used by this environment. Store production values in the platform's secret manager. The sample Compose file binds the web port to loopback for a local reverse proxy or staging check.

```sh
docker compose --env-file .env.portable config --quiet
docker compose --env-file .env.portable up -d --build --wait
curl --fail http://localhost:3000/api/healthz
```

`Dockerfile.web` builds a standalone Next.js image on port `3000`. `Dockerfile.api` builds an x86-64 FastAPI image on port `8765` with the default Laya checkpoint and tokenizer cached at build time. Build from a tagged commit and retain both immutable image digests for rollback. The build runners need access to the public dependency registries and model assets. Configure `ASSESSMENT_API_URL` at runtime, with the same `PROOFLOOP_PROXY_TOKEN` in both containers. Give database, provider, OAuth, and email credentials only to the API.

The `/healthz` API probe checks the database. The web probe is `/api/healthz`. Check Judge0 separately by running a small Python and JavaScript assessment in staging, including the debug round. Keep an API replica running for deadline grading, delayed mail, and evidence expiry. Set ingress timeouts to accommodate streaming race updates and long assessment requests. When using a gateway-controlled client IP header, set `PROOFLOOP_CLIENT_IP_HEADER` on the frontend only after verifying the gateway overwrites the header or appends the trusted client address as the last value. Restrict direct access to the web container to that gateway.

## AWS and Azure mapping

| Component | AWS | Azure |
| --- | --- | --- |
| OCI images | ECR | ACR |
| Web and API | Separate ECS services, web behind an HTTPS load balancer and API on private service discovery | Separate Container Apps, external web ingress and internal API ingress |
| PostgreSQL | RDS for PostgreSQL in private subnets | Azure Database for PostgreSQL Flexible Server with private access |
| Judge0 | Dedicated private execution hosts | Dedicated private execution hosts |
| Secrets | Secrets Manager | Key Vault |

Keep at least one API replica active on either platform. Pick CPU and memory limits based on a staging assessment with Laya enabled. Start the API against a new or restored schema with one replica, then scale after tables are initialized. Route web traffic and Google sign-ins through a stable domain you control. Register `https://your-domain/api/auth/callback/google` and set `PROOFLOOP_APP_ORIGIN` to that domain for secure cookies and emails.

## Move the live database

1. Restore a PostgreSQL backup of the private application schema into a staging environment. Use `pg_dump` with `--schema=proofloop` if the source uses that name. Keep the backup encrypted and restore to a database with an application role that owns its restored schema. Leave Supabase service schemas and Vault secrets with the source service.
2. Rehearse sign-in, workspace permissions, challenge publishing, Python and JavaScript execution, deadline submission, evaluator review, Excel export, and a race. Use a staging mail setup so a restored queue cannot send candidate messages. Benchmark the assessment and runner before sizing production.
3. At cutover, allow timed attempts to finish and quiesce the old application and scheduler before taking the final backup. Restore that backup at the target and bring up the new API and web. Verify sign-in and scorecards, then switch the custom domain. Keep the old deployment available for rollback and coordinate database writes if rolling back after new attempts start.

The `Portable container smoke test` workflow builds both images and checks the web proxy, a local PostgreSQL service, and protected API access. Its Judge0 setting marks the configured runner path for the smoke test. Run the separate Judge0 execution checks on the target staging infrastructure before a cutover.

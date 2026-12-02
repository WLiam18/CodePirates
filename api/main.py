import asyncio
import contextlib
import copy
import hmac
import logging
import os
import secrets
import time
import uuid
from threading import Event, Thread
from typing import Annotated, Any, Literal

from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator, model_validator

from . import accounts, circuit_coach, drives, google_login, grading, intelligence, notifications, operations, races, runner, store, training
from .race_updates import RaceUpdates
from .catalog import COMMON_RUBRIC

logger = logging.getLogger(__name__)
SUBMISSION_LEASE = 30
SUBMISSION_MAX_TRIES = 3

def identifier():
    return uuid.uuid4().hex

def event(record, label, **data):
    record["events"].append({"type": label, "at": time.time(), **data})

def revision(record, source):
    item = {"id": identifier(), "code": record["code"], "adapter": record["adapter"], "source": source, "at": time.time()}
    record["revisions"].append(item)
    return item["id"]

def initial(challenge, candidate, synthetic=False):
    now = time.time()
    record = {"id": identifier(), "access": secrets.token_urlsafe(32), "candidate": candidate,
              "challenge": copy.deepcopy(challenge), "started": now, "deadline": now + challenge["minutes"] * 60,
              "stage": "build", "synthetic": synthetic, "code": challenge["starter"],
              "adapter": runner.initial_adapter(challenge["language"]), "events": [], "turns": [], "revisions": [],
              "published_runs": [], "build_results": [], "debug_results": [], "compaction": {"through": 0, "decisions": [], "failures": {}},
              "operation": None}
    revision(record, "starter")
    event(record, "Session started")
    return record

def packed_challenge(record):
    public = ("id", "title", "description", "language", "minutes", "budget", "version", "published")
    return {**{key: record[key] for key in public},
            "cases": [{key: case[key] for key in ("id", "name", "args", "expected")} for case in record["cases"] if not case["hidden"]],
            "hidden_count": sum(case["hidden"] for case in record["cases"])}

def summary(record, evaluator=True):
    result = {"id": record["id"], "candidate": record["candidate"], "challenge": packed_challenge(record["challenge"]),
            "stage": record["stage"], "deadline": record["deadline"], "started": record["started"], "synthetic": record["synthetic"],
            "score": grading.score(record), "used": grading.tokens(record),
            "turn_count": len(record["turns"])}
    if record.get("training_round"):
        result["training_round"] = record["training_round"]
    if evaluator:
        usage = grading.token_metrics(record)
        result.update(saved=usage["estimated_saved"], token_metrics=usage)
        if "report" in record:
            result["report"] = record["report"]
    return result

def view(record, evaluator=False):
    fields = ("code", "adapter", "revisions", "published_runs", "events")
    result = {**summary(record, evaluator=evaluator), **{key: record[key] for key in fields},
              "busy": bool(active_operation(record)), "server_now": time.time(),
              "can_use_ai": bool(os.getenv("GROQ_API_KEY")), "model": intelligence.MODEL,
              "checkpoints": {name: record.get(name + "_revision") for name in ("build", "debug")},
              "build_counts": counts(record["build_results"]), "debug_counts": counts(record["debug_results"])}
    queued = queued_submission(record)
    if queued or record.get("last_submission"):
        result["submission"] = ({"id": queued["id"], "state": "working"}
                                if queued else record["last_submission"])
    if evaluator:
        result.update(turns=record["turns"], compaction=record["compaction"], build_results=record["build_results"],
                      debug_results=record["debug_results"], note=record.get("note", ""))
    else:
        public_turn_fields = ("id", "request_id", "at", "prompt", "message", "code", "model", "revision_id", "evidence", "stage")
        result["turns"] = [{**{key: turn[key] for key in public_turn_fields if key in turn},
                            "usage": {key: turn["usage"][key] for key in ("input", "output")}} for turn in record["turns"]]
    return result

def counts(results):
    return {"passed": sum(row["passed"] for row in results), "total": len(results)}

def save(record, notify_completion=False):
    if not store.save_session(record, notify_completion=notify_completion):
        raise HTTPException(409, "The session changed in another request. Refresh and retry.")

def session(key, access, request):
    record = store.get("sessions", key)
    if not record or record["synthetic"] or not hmac.compare_digest(record["access"], access or ""):
        raise HTTPException(404, "Candidate session could not be found.")
    if record.get("account_id"):
        user = accounts.current(request)
        if not user or user["id"] != record["account_id"]:
            raise HTTPException(404, "Candidate session could not be found.")
    return expire(record)

def expire(record):
    if (record["stage"] in ("build", "debug") and time.time() >= record["deadline"]
            and not active_operation(record)):
        if "_revision" not in record:
            record = lookup("sessions", record["id"])
            return expire(record)
        record["stage"] = "expired"
        record["operation"] = None
        if not record.get("graded_rubric") or record.get("graded_turn_count", 0) < len(record["turns"]):
            record["graded_rubric"], _ = grading.rubric_score(record, use_laya=False)
            record["laya_status"] = "review-required" if record["turns"] else "no-prompts"
        event(record, "Session expired")
        if not store.save_session(record, notify_completion=True):
            return expire(lookup("sessions", record["id"]))
    return record

def queued_submission(record):
    operation = record.get("operation")
    return operation if operation and operation["kind"] == "submit" and "final" in operation else None


def active_operation(record):
    return queued_submission(record) or (record["operation"] and record["operation"]["until"] > time.time())

def writable(record):
    if record["stage"] in ("complete", "expired"):
        raise HTTPException(409, "This session has ended.")
    if active_operation(record):
        raise HTTPException(409, "Another operation is in progress.")

def lock(record, kind):
    writable(record)
    record["operation"] = {"id": identifier(), "kind": kind, "until": time.time() + 240}
    save(record)

def clear(record):
    current = store.get("sessions", record["id"])
    if current and current["operation"] and current["operation"]["id"] == record["operation"]["id"]:
        current["operation"] = None
        store.save_session(current)

def lookup(table, key):
    record = store.get(table, key)
    if not record:
        raise HTTPException(404, "Record not found")
    return record

def role(key, admin=False):
    configured = [os.getenv("ADMIN_ACCESS_KEY")]
    if not admin:
        configured.append(os.getenv("EVALUATOR_ACCESS_KEY"))
    if not any(value and hmac.compare_digest(value, key or "") for value in configured):
        raise HTTPException(403, "An authorized workspace access key is required.")

def workspace_scope(request, key, admin=False):
    if key:
        role(key, admin=admin)
        return None
    user = accounts.current(request)
    if not user:
        raise HTTPException(403, "Sign in to your workspace to continue.")
    if admin and user["role"] != "admin":
        raise HTTPException(403, "Only workspace administrators can do this.")
    if user["role"] not in ("admin", "evaluator"):
        raise HTTPException(403, "Only administrators and evaluators can view scorecards.")
    return user["workspace_id"]

def review_record(request, key, session_id):
    scope = workspace_scope(request, key)
    if store.session_workspace(session_id) != scope:
        raise HTTPException(404, "Record not found")
    return expire(lookup("sessions", session_id))

class Case(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=100)
    args: list[Any] = Field(max_length=20)
    expected: Any
    hidden: bool = False
    debug: bool = True
    weight: int = Field(default=1, ge=1, le=20)

class Criterion(BaseModel):
    id: str
    label: str = Field(min_length=1, max_length=80)
    anchors: list[Annotated[str, Field(min_length=1, max_length=250)]] = Field(min_length=3, max_length=3)

class Challenge(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=55)
    title: str = Field(min_length=1, max_length=90)
    description: str = Field(min_length=10, max_length=5000)
    language: Literal["python", "javascript"] = "python"
    minutes: int = Field(ge=1, le=180)
    budget: int = Field(ge=500, le=100000)
    starter: str = Field(min_length=1, max_length=16000)
    reference: str = Field(min_length=1, max_length=16000)
    regression: str = Field(min_length=1, max_length=1000)
    rubric: list[Criterion] = Field(min_length=6, max_length=6)
    cases: list[Case] = Field(min_length=2, max_length=20)
    published: bool = False

    @model_validator(mode="after")
    def validate_setup(self):
        if [row.id for row in self.rubric] != [row["id"] for row in COMMON_RUBRIC]:
            raise ValueError("Rubric criterion IDs and order must match the six scoring categories")
        if len({case.id for case in self.cases}) != len(self.cases):
            raise ValueError("Case IDs must be unique")
        if all(case.hidden for case in self.cases) or not any(case.hidden for case in self.cases):
            raise ValueError("Add at least one public and one hidden test")
        if not any(case.debug and not case.hidden for case in self.cases):
            raise ValueError("Add at least one public debugging case")
        return self

class Join(BaseModel):
    candidate: str = Field(min_length=1, max_length=80)
    @field_validator("candidate")
    @classmethod
    def strip_name(cls, value):
        if not value.strip():
            raise ValueError("Enter a candidate name")
        return value.strip()

class Draft(BaseModel):
    code: str | None = Field(default=None, max_length=16000)
    adapter: str | None = Field(default=None, max_length=4000)
    stage: Literal["build", "debug"] | None = None

class Submission(Draft):
    request_id: str = Field(pattern=r"^[a-f0-9-]{36}$")
    stage: Literal["build", "debug"]
    revision_id: str | None = Field(default=None, max_length=64)


class Prompt(BaseModel):
    prompt: str = Field(min_length=1, max_length=5000)
    evidence_id: str | None = Field(default=None, max_length=60)
    request_id: str = Field(default="", max_length=64)

class Integrity(BaseModel):
    type: Literal["Tab switched", "Paste detected", "Paste blocked"]

class Notes(BaseModel):
    note: str = Field(max_length=3000)

class Adjustment(BaseModel):
    level: int = Field(ge=0, le=2)
    reason: str = Field(min_length=5, max_length=500)

@contextlib.asynccontextmanager
async def lifespan(app):
    await asyncio.to_thread(store.startup)
    await asyncio.to_thread(store.open_pool)
    app.state.race_updates = RaceUpdates()
    race_relay = asyncio.create_task(app.state.race_updates.relay(store.DATABASE_URL))
    mail_worker = asyncio.create_task(notifications.worker()) if notifications.mail_mode() != "disabled" else None
    try:
        yield
    finally:
        workers = [task for task in (race_relay, mail_worker) if task is not None]
        for task in workers:
            task.cancel()
        await asyncio.gather(*workers, return_exceptions=True)
        await asyncio.to_thread(store.close_pool)

app = FastAPI(title="ProofLoop Assessment API", lifespan=lifespan)
app.include_router(accounts.router)
app.include_router(google_login.router)
app.include_router(drives.router)
app.include_router(operations.router)
app.include_router(training.router)
app.include_router(races.router)
app.include_router(circuit_coach.router)

@app.middleware("http")
async def verify_proxy(request: Request, call_next):
    token = os.getenv("PROOFLOOP_PROXY_TOKEN")
    incoming = request.headers.get("X-ProofLoop-Proxy", "")
    if token and not hmac.compare_digest(token, incoming):
        return Response(status_code=403)
    response = await call_next(request)
    response.headers["X-ProofLoop-API"] = "1"
    return response

CandidateKey = Annotated[str | None, Header(alias="X-Session-Key")]
AdminKey = Annotated[str | None, Header(alias="X-Workspace-Key")]
GroqKey = Annotated[str | None, Header(alias="X-Groq-Key")]

@app.get("/health")
def health():
    runner_name = "Vercel Sandbox" if os.getenv("PROOFLOOP_RUNNER_URL") else "Judge0" if os.getenv("JUDGE0_URL") else "Docker"
    return {"status": "ok", "model": intelligence.MODEL, "provider_configured": bool(os.getenv("GROQ_API_KEY")),
            "runner": runner_name, "release": os.getenv("PROOFLOOP_RELEASE"),
            "database": "postgres" if store.DATABASE_URL else "sqlite"}


@app.post("/v1/internal/notifications")
def dispatch_notifications(request: Request, readiness: bool = False):
    secret = os.getenv("PROOFLOOP_CRON_SECRET", "")
    if not secret or not hmac.compare_digest(request.headers.get("Authorization", ""), "Bearer " + secret):
        raise HTTPException(401, "Scheduler authentication required.")
    if readiness:
        return {"database": "postgres" if store.DATABASE_URL else "sqlite", "connections": store.DATABASE_STARTUP,
                "email_mode": notifications.mail_mode()}
    return {"processed": notifications.drain()}

@app.get("/v1/challenges")
def challenges():
    return [packed_challenge(record) for record in store.collection("challenges") if record["published"]]

@app.get("/v1/admin/challenges")
def admin_index(request: Request, key: AdminKey = None):
    scope = workspace_scope(request, key, admin=True)
    return list(store.workspace_challenges(scope).values()) if scope else store.collection("challenges")

@app.put("/v1/admin/challenges/{slug}")
def admin_save(slug: str, payload: Challenge, request: Request, key: AdminKey = None):
    scope = workspace_scope(request, key, admin=True)
    if slug != payload.id:
        raise HTTPException(422, "Challenge ID does not match this route")
    previous = store.workspace_challenges(scope).get(slug) if scope else store.get("challenges", slug)
    record = payload.model_dump()
    record["version"] = previous["version"] + 1 if previous else 1
    if record["published"] and (not previous or any(record[field] != previous[field] for field in ("reference", "regression", "language", "cases", "published"))):
        try:
            baseline = runner.evaluate(record["reference"], runner.initial_adapter(record["language"]), record["cases"], record["language"])
            debug = runner.evaluate(record["reference"], runner.mutated_adapter(record), [row for row in record["cases"] if row["debug"]], record["language"])
        except runner.RunnerError as error:
            raise HTTPException(503, str(error)) from error
        if not all(row["passed"] for row in baseline):
            raise HTTPException(422, "Reference solution must pass every build test.")
        if not any(not row["passed"] and not row["hidden"] and not row["error"] for row in debug):
            raise HTTPException(422, "The mutation must produce a wrong result on a public debug test.")
    if scope:
        store.write_workspace_challenge(scope, record)
    else:
        store.write_challenge(record)
    return record

@app.post("/v1/challenges/{slug}/join", status_code=201)
def join(slug: str, payload: Join):
    record = lookup("challenges", slug)
    if not record["published"]:
        raise HTTPException(404, "Challenge is not published.")
    instance = initial(record, payload.candidate)
    store.create_session(instance)
    return {"access": instance["access"], "session": view(instance)}

@app.post("/v1/check-in/begin")
def begin_drive(payload: drives.CheckIn, request: Request):
    record = expire(drives.redeem(payload, request, initial))
    return {"access": record["access"], "session": view(record)}

@app.get("/v1/candidate")
def candidate_workspace(request: Request):
    user = accounts.require_candidate(request)
    challenges = store.workspace_challenges(user["workspace_id"])
    attempts = sorted(store.candidate_records(user["id"]), key=lambda row: row["started"], reverse=True)
    return {"challenges": [packed_challenge(row) for row in challenges.values() if row["published"]],
            "attempts": [summary(expire(row), evaluator=False) for row in attempts],
            "training": training.learner_rounds(user["id"])}

@app.post("/v1/candidate/challenges/{slug}")
def start_candidate_attempt(slug: str, request: Request):
    user = accounts.require_candidate(request)
    challenge = store.workspace_challenges(user["workspace_id"]).get(slug)
    if not challenge or not challenge["published"]:
        raise HTTPException(404, "This challenge is not available.")
    record = initial(challenge, user["name"])
    record["account_id"] = user["id"]
    attempt = store.create_candidate_attempt(record, user["workspace_id"], user["id"])
    return {"access": attempt["access"], "session": view(attempt)}

@app.get("/v1/candidate/attempts/{session_id}")
def candidate_attempt(session_id: str, request: Request):
    user = accounts.require(request)
    record = store.get("sessions", session_id)
    if not record or record.get("account_id") != user["id"]:
        raise HTTPException(404, "Candidate session could not be found.")
    return {"access": record["access"], "session": view(expire(record))}

@app.get("/v1/sessions/{key}")
def read(key: str, request: Request, tasks: BackgroundTasks, access: CandidateKey = None):
    record = session(key, access, request)
    schedule_submission(tasks, record)
    return view(record)

@app.put("/v1/sessions/{key}/draft")
def draft(key: str, payload: Draft, request: Request, access: CandidateKey = None):
    record = session(key, access, request)
    writable(record)
    if payload.stage and payload.stage != record["stage"]:
        raise HTTPException(409, "This draft belongs to the previous round.")
    require_saved_source(record, payload)
    return {"saved": True}


def require_saved_source(record, payload):
    # Older clients may still send file contents. They can confirm, but cannot overwrite, the saved revision.
    for field in ("code", "adapter"):
        text = getattr(payload, field)
        if text is not None and text != record[field]:
            raise HTTPException(409, "Assessment code is read-only. Apply an AI proposal to update it.")

@app.post("/v1/sessions/{key}/integrity", status_code=204)
def integrity(key: str, payload: Integrity, request: Request, access: CandidateKey = None):
    for _ in range(3):
        record = session(key, access, request)
        if len(record["events"]) >= 500 or record["stage"] not in ("build", "debug") or active_operation(record):
            break
        event(record, payload.type)
        if store.save_session(record):
            break
    return Response(status_code=204)

def public_results(rows):
    return [row for row in rows if not row["hidden"]]

def selected_evidence(record, evidence_id):
    if not evidence_id:
        return []
    for run in reversed(record["published_runs"]):
        if run["stage"] != record["stage"]:
            continue
        for row in run["cases"]:
            if row["id"] == evidence_id and not row["passed"]:
                return [{**{key: row[key] for key in ("id", "name", "args", "expected", "actual", "error")},
                         "run_id": run["id"], "revision_id": run["revision_id"]}]
    return []

@app.post("/v1/sessions/{key}/estimate")
def estimate(key: str, payload: Prompt, request: Request, access: CandidateKey = None):
    record = session(key, access, request)
    _, receipt, _ = intelligence.context(record, payload.prompt, selected_evidence(record, payload.evidence_id))
    quote = intelligence.budget_quote(record, receipt, grading.tokens(record))
    return {"context": {"compact": receipt["compact"]}, "hint": intelligence.prompt_hint(record, payload.prompt),
            "budget": {"can_send": quote["can_send"]}}

@app.post("/v1/sessions/{key}/prompt")
def prompt(key: str, payload: Prompt, request: Request, access: CandidateKey = None, groq_key: GroqKey = None):
    record = session(key, access, request)
    if payload.request_id and any(turn.get("request_id") == payload.request_id for turn in record["turns"]):
        return view(record)
    writable(record)
    if not payload.prompt.strip():
        raise HTTPException(422, "Enter a prompt.")
    evidence = selected_evidence(record, payload.evidence_id)
    messages, comparison, _ = intelligence.context(record, payload.prompt, evidence)
    quote = intelligence.budget_quote(record, comparison, grading.tokens(record))
    if not quote["can_send"]:
        raise HTTPException(409, "The remaining budget is too small for this request. Try a shorter prompt.")
    lock(record, "prompt")
    try:
        message, code, usage = intelligence.generate(messages, os.getenv("GROQ_API_KEY") or groq_key, quote["completion_cap"])
    except intelligence.AIError as error:
        clear(record)
        raise HTTPException(error.status, str(error), headers=error.headers) from error
    except Exception:
        clear(record)
        raise
    if record["stage"] == "debug" and len(code) > 4000:
        message, code = "The proposed adapter exceeded the file limit. Ask for a smaller repair.", ""
    turn = {"id": identifier(), "request_id": payload.request_id, "at": time.time(), "prompt": payload.prompt,
            "message": message, "code": code, "model": intelligence.MODEL, "usage": usage, "context": comparison,
            "evidence": evidence, "revision_id": record["revisions"][-1]["id"], "stage": record["stage"]}
    record["turns"].append(turn)
    record["compaction"] = intelligence.distill(record)
    record["operation"] = None
    event(record, "AI response received", turn_id=turn["id"], revision_id=turn["revision_id"])
    save(record)
    return view(record)

@app.post("/v1/sessions/{key}/apply/{turn_id}")
def apply(key: str, turn_id: str, request: Request, access: CandidateKey = None):
    record = session(key, access, request)
    writable(record)
    turn = next((turn for turn in record["turns"] if turn["id"] == turn_id), None)
    if not turn or not turn["code"] or intelligence.turn_stage(turn) != record["stage"]:
        raise HTTPException(409, "This proposal cannot be applied.")
    if turn["revision_id"] != record["revisions"][-1]["id"]:
        raise HTTPException(409, "This proposal is based on an earlier revision. Ask the assistant to update it.")
    record["adapter" if record["stage"] == "debug" else "code"] = turn["code"]
    new_revision = revision(record, "AI proposal")
    event(record, "Proposal applied", turn_id=turn_id, revision_id=new_revision)
    save(record)
    return view(record)

def run_suite(record, cases, adapter=None):
    try:
        return runner.evaluate(record["code"], record["adapter"] if adapter is None else adapter, cases, record["challenge"]["language"])
    except runner.RunnerError as error:
        raise HTTPException(503, str(error)) from error

def log_run(record, rows, label):
    run = {"id": identifier(), "at": time.time(), "stage": record["stage"], "label": label, "cases": public_results(rows),
           "counts": counts(rows), "revision_id": record["revisions"][-1]["id"]}
    record["published_runs"].append(run)
    event(record, label, run_id=run["id"], revision_id=run["revision_id"])

@app.post("/v1/sessions/{key}/run")
def run(key: str, request: Request, access: CandidateKey = None):
    record = session(key, access, request)
    lock(record, "run")
    suite = [row for row in record["challenge"]["cases"] if not row["hidden"] and (record["stage"] != "debug" or row["debug"])]
    try:
        log_run(record, run_suite(record, suite), "Public tests run")
    except Exception:
        clear(record)
        raise
    record["operation"] = None
    save(record)
    return view(record)

def grade_submission(record, final):
    cases = record["challenge"]["cases"]
    if record["stage"] == "build":
        results = run_suite(record, cases)
        log_run(record, results, "Build submitted")
        record["build_results"] = results
        record["build_revision"] = record["revisions"][-1]["id"]
        if all(row["passed"] for row in results):
            public_debug = [row for row in cases if row["debug"] and not row["hidden"]]
            adapter = runner.mutated_adapter(record["challenge"])
            reproduction = run_suite(record, public_debug, adapter)
            if not any(not row["passed"] and not row["error"] for row in reproduction):
                # Some valid solutions serialize to the same result from a different runtime type.
                fallback = ('return {"result": result};' if record["challenge"]["language"] == "javascript"
                            else 'return {"result": result}')
                adapter = runner.mutated_adapter({**record["challenge"], "regression": fallback})
                reproduction = run_suite(record, public_debug, adapter)
            record["adapter"] = adapter
            record["stage"] = "debug"
            new_revision = revision(record, "Injected regression")
            event(record, "Regression injected", revision_id=new_revision)
            log_run(record, reproduction, "Regression reproduced")
        elif final:
            record["stage"] = "complete"
    else:
        results = run_suite(record, [row for row in cases if row["debug"]])
        log_run(record, results, "Debug submitted")
        record["debug_results"] = results
        record["debug_revision"] = record["revisions"][-1]["id"]
        if all(row["passed"] for row in results) or final:
            record["stage"] = "complete"
    if record["stage"] == "complete":
        record["graded_rubric"], record["laya_status"] = grading.rubric_score(record)
        record["graded_turn_count"] = len(record["turns"])
        event(record, "Assessment completed")

def schedule_submission(tasks, record):
    operation = queued_submission(record)
    if operation and operation["until"] <= time.time():
        tasks.add_task(process_submission, record["id"], operation["id"])


def refresh_submission_lease(key, owner, stop):
    while not stop.wait(8):
        try:
            current = store.get("sessions", key)
            operation = current and queued_submission(current)
            if not operation or operation.get("worker") != owner:
                return
            operation["until"] = time.time() + SUBMISSION_LEASE
            store.save_session(current)
        except Exception:
            logger.warning("Could not renew the assessment submission lease.")


def complete_submission(current, request_id, result=None, error=None):
    outcome = {"id": request_id, "state": "failed" if error else "done"}
    if error:
        outcome["error"] = error
    record = result if result is not None else current
    record["_revision"] = current["_revision"]
    record["last_submission"] = outcome
    record.setdefault("submission_receipts", []).append(request_id)
    record["operation"] = None
    store.save_session(record, notify_completion=record["stage"] == "complete")


def process_submission(key, request_id):
    record = store.get("sessions", key)
    operation = record and queued_submission(record)
    if not operation or operation["id"] != request_id or operation["until"] > time.time():
        return
    if operation["attempts"] >= SUBMISSION_MAX_TRIES:
        complete_submission(record, request_id, error="Evaluation interrupted. Your revision is saved. Try submitting again.")
        return
    worker = identifier()
    operation.update(worker=worker, until=time.time() + SUBMISSION_LEASE, attempts=operation["attempts"] + 1)
    if not store.save_session(record):
        return
    stop = Event()
    heartbeat = Thread(target=refresh_submission_lease, args=(key, worker, stop), daemon=True)
    heartbeat.start()
    error = None
    retry = False
    try:
        grade_submission(record, operation["final"])
    except HTTPException as failure:
        error = "The test runner couldn’t finish. Your revision is saved. Try submitting again."
        retry = failure.status_code == 503 and operation["attempts"] < 2
    except Exception:
        logger.exception("Assessment evaluation interrupted.")
        error = "Evaluation interrupted. Your revision is saved. Try submitting again."
    finally:
        stop.set()
        heartbeat.join()
    current = store.get("sessions", key)
    current_operation = current and queued_submission(current)
    if not current_operation or current_operation.get("worker") != worker:
        return
    if retry:
        current_operation.update(worker=None, until=time.time() + 3)
        store.save_session(current)
    else:
        complete_submission(current, request_id, result=None if error else record, error=error)


@app.post("/v1/sessions/{key}/submit")
def submit(key: str, request: Request, tasks: BackgroundTasks, final: bool = False,
           access: CandidateKey = None, payload: Submission | None = None):
    if payload is None:
        record = session(key, access, request)
        lock(record, "submit")
        try:
            grade_submission(record, final)
        except Exception:
            clear(record)
            raise
        record["operation"] = None
        save(record, notify_completion=record["stage"] == "complete")
        return view(record)

    for _ in range(4):
        record = session(key, access, request)
        operation = queued_submission(record)
        if operation or payload.request_id in record.get("submission_receipts", []):
            schedule_submission(tasks, record)
            return view(record)
        writable(record)
        if record["stage"] != payload.stage:
            raise HTTPException(409, "This assessment has moved to the next round. Refresh the workspace.")
        if payload.revision_id is not None and payload.revision_id != record["revisions"][-1]["id"]:
            raise HTTPException(409, "The applied revision has changed. Review the current code and submit again.")
        require_saved_source(record, payload)
        record["operation"] = {"id": payload.request_id, "kind": "submit", "final": final,
                               "until": 0, "worker": None, "attempts": 0}
        if store.save_session(record):
            schedule_submission(tasks, record)
            return view(record)
    raise HTTPException(409, "The assessment changed while submitting. Try again.")

ReportSource = Literal["individual", "cohort", "placement", "practice", "synthetic"]


@app.get("/v1/evaluation")
def evaluation(request: Request, key: AdminKey = None, drive_id: str | None = None,
               source: ReportSource | None = None, group_id: str | None = None):
    scope = workspace_scope(request, key)
    records = store.evaluation_records(scope, drive_id, source, group_id)
    records.sort(key=lambda pair: pair[0]["started"], reverse=True)
    return [summary({**expire(row), "report": report}) for row, report in records]

@app.get("/v1/evaluation/export.xlsx")
def download(request: Request, key: AdminKey = None, drive_id: str | None = None,
             source: ReportSource | None = None, group_id: str | None = None):
    scope = workspace_scope(request, key)
    records = store.evaluation_records(scope, drive_id, source, group_id)
    return Response(grading.export({**expire(row), "report": report} for row, report in records),
                    media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="proofloop-scorecards.xlsx"'})

@app.get("/v1/evaluation/{session_id}")
def review(session_id: str, request: Request, tasks: BackgroundTasks, key: AdminKey = None):
    record = review_record(request, key, session_id)
    schedule_submission(tasks, record)
    return view(record, evaluator=True)

@app.put("/v1/evaluation/{session_id}/note")
def note(session_id: str, payload: Notes, request: Request, key: AdminKey = None):
    record = review_record(request, key, session_id)
    if active_operation(record):
        raise HTTPException(409, "The session is processing a request.")
    record["note"] = payload.note
    event(record, "Evaluator note saved")
    save(record)
    return {"saved": True}

@app.put("/v1/evaluation/{session_id}/rubric/{criterion_id}")
def adjust_rubric(session_id: str, criterion_id: str, payload: Adjustment, request: Request, key: AdminKey = None):
    record = review_record(request, key, session_id)
    if active_operation(record) or record["stage"] not in ("complete", "expired"):
        raise HTTPException(409, "Wait until the assessment has ended.")
    row = next((item for item in record.get("graded_rubric", []) if item["id"] == criterion_id), None)
    if not row:
        raise HTTPException(404, "Rubric criterion not found.")
    previous = row["points"]
    current = row["maximum"] * payload.level / 2
    if "original" not in row:
        row["original"] = {field: row[field] for field in ("points", "source", "reason")}
    row.update(points=current, source="Evaluator", reason=payload.reason, review=False)
    event(record, "Rubric adjusted", criterion=criterion_id, previous=previous, score=current, reason=payload.reason)
    save(record)
    return view(record, evaluator=True)

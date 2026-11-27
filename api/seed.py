"""Create explicitly labeled synthetic sessions with real sandbox test evaluations."""
import hashlib
import time

from . import grading, intelligence, runner, store
from .catalog import TEMPLATES
from .main import event, identifier, initial, log_run, revision

FIRST = "Implement solve in Python. Return seconds as a non-negative integer, and return None when attempts are exhausted. Example: due now returns 0. Verify with a test for 0."
FOLLOW = "The due-now case should return zero. Change only the boundary behavior and preserve the exhausted case."
WRONG = """def solve(retry_at, now, attempts_remaining):
    if attempts_remaining == 0:
        return None
    if retry_at <= now:
        return None
    return retry_at - now
"""
PARTIAL_ADAPTER = """def postprocess(result):
    return None if result is None or result == 1 else result
"""

def seed():
    store.initialize()
    challenge = TEMPLATES[0]
    suite = challenge["cases"]
    baseline = runner.initial_adapter(challenge["language"])
    mutation = runner.mutated_adapter(challenge)
    good = runner.evaluate(challenge["reference"], baseline, suite, "python")
    failed = runner.evaluate(WRONG, baseline, suite, "python")
    bug = runner.evaluate(challenge["reference"], mutation, suite, "python")
    partial = runner.evaluate(challenge["reference"], PARTIAL_ADAPTER, suite, "python")
    assert all(row["passed"] for row in good) and any(not row["passed"] for row in bug)
    people = [
        ("Alex Rivera", 3, 2850, FIRST, good, good),
        ("Blair Morgan", 6, 7420, FIRST, good, good),
        ("Casey Chen", 4, 4130, FIRST, good, partial),
        ("Drew Patel", 2, 3610, "Write a Python function for the scheduler. Test it.", failed, []),
        ("Ellis Brooks", 5, 5880, FIRST, good, bug),
    ]
    for index, (name, turns, target, first, build, debug) in enumerate(people):
        key = "synthetic-" + hashlib.sha256(name.encode()).hexdigest()[:20]
        if store.get("sessions", key):
            continue
        record = initial(challenge, name, synthetic=True)
        record.update(id=key, deadline=time.time() - 3600, started=time.time() - 4800 - index * 60)
        for i in range(turns):
            prompt = first if not i else FOLLOW if i % 2 else f"Verify additional coverage attempt {i}. Keep zero and None semantics unchanged."
            evidence = [{field: failed[1][field] for field in ("id", "name", "args", "expected", "actual", "error")}] if i else []
            _, receipt, _ = intelligence.context(record, prompt, evidence)
            size = target // turns + (target % turns if i == turns - 1 else 0)
            turn = {"id": identifier(), "request_id": "", "at": time.time(), "prompt": prompt,
                    "message": "Proposed a focused retry scheduler implementation.", "code": WRONG if not i else challenge["reference"],
                    "model": "synthetic-fixture", "usage": {"input": size * 2 // 3, "output": size - size * 2 // 3, "cached": 0},
                    "context": receipt, "evidence": evidence, "revision_id": record["revisions"][-1]["id"]}
            record["turns"].append(turn)
            event(record, "AI response received", turn_id=turn["id"], revision_id=turn["revision_id"])
            record["code"] = turn["code"]
            if not i:
                revision(record, "AI proposal")
                log_run(record, [row for row in failed if not row["hidden"]], "Public tests run")
        record["compaction"] = intelligence.distill(record)
        record["code"] = challenge["reference"] if build is good else WRONG
        record["build_revision"] = revision(record, "Build checkpoint")
        record["build_results"] = build
        log_run(record, build, "Build submitted")
        if debug:
            record["stage"] = "debug"
            record["adapter"] = mutation
            event(record, "Regression injected", revision_id=revision(record, "Injected regression"))
            log_run(record, [row for row in bug if not row["hidden"]], "Regression reproduced")
            record["adapter"] = baseline if debug is good else PARTIAL_ADAPTER if debug is partial else mutation
            record["debug_revision"] = revision(record, "Debug checkpoint")
            record["debug_results"] = debug
            log_run(record, debug, "Debug submitted")
        record["stage"] = "complete"
        record["graded_rubric"], record["laya_status"] = grading.rubric_score(record, use_laya=False)
        event(record, "Assessment completed")
        store.create_session(record)

if __name__ == "__main__":
    seed()

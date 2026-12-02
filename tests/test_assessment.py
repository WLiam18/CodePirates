import io
import os
import tempfile
import time
import uuid
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from api import grading, intelligence, runner, store
from api.catalog import TEMPLATES
from api.main import app, initial

class AssessmentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.settings = patch.multiple(store, SQLITE_PATH=Path(self.temp.name) / "assessment.sqlite", DATABASE_URL="")
        self.settings.start()
        self.environment = patch.dict(os.environ, {"ADMIN_ACCESS_KEY": "local-integration-test"})
        self.environment.start()
        self.client = TestClient(app)
        self.client.__enter__()
        response = self.client.post("/v1/challenges/retry-scheduler/join", json={"candidate": "Integration Candidate"})
        self.assertEqual(response.status_code, 201)
        credentials = response.json()
        self.sid = "/v1/sessions/" + credentials["session"]["id"]
        self.headers = {"X-Session-Key": credentials["access"]}

    def tearDown(self):
        self.client.__exit__(None, None, None)
        self.environment.stop()
        self.settings.stop()
        self.temp.cleanup()

    def apply_ai(self, code, prompt="Implement this."):
        usage = {"input": 100, "output": 50, "cached": 0}
        with patch.object(intelligence, "generate", return_value=("Proposed change.", code, usage)):
            response = self.client.post(self.sid + "/prompt", headers=self.headers, json={"prompt": prompt})
        self.assertEqual(response.status_code, 200, response.text)
        turn_id = response.json()["turns"][-1]["id"]
        applied = self.client.post(self.sid + "/apply/" + turn_id, headers=self.headers)
        self.assertEqual(applied.status_code, 200, applied.text)
        return applied.json()

    def test_access_controls_and_provider_errors(self):
        self.assertEqual(self.client.get(self.sid).status_code, 404)
        self.assertEqual(self.client.get("/v1/evaluation").status_code, 403)
        public = self.client.get("/v1/challenges").json()[0]
        self.assertNotIn("reference", public)
        self.assertNotIn("regression", public)
        self.assertTrue(all(case["id"] not in {"case-5", "case-6", "case-7", "case-8"} for case in public["cases"]))
        with patch.dict(os.environ, {"GROQ_API_KEY": ""}):
            response = self.client.post(self.sid + "/prompt", headers=self.headers,
                                        json={"prompt": "Implement the scheduling function", "request_id": "no-key"})
        self.assertEqual(response.status_code, 502)
        self.assertIn("Groq API key", response.json()["detail"])
        record = self.client.get(self.sid, headers=self.headers).json()
        self.assertFalse(record["busy"])
        self.assertEqual(record["used"], 0)
        self.assertNotIn("token_metrics", record)
        self.assertNotIn("compaction", record)
        quote = self.client.post(self.sid + "/estimate", headers=self.headers, json={"prompt": "Implement the retry scheduler"}).json()
        self.assertEqual(set(quote["context"]), {"compact"})

    def test_adaptive_compaction_preserves_full_evidence(self):
        record = initial(TEMPLATES[0], "Integration")
        for index in range(7):
            record["turns"].append({"id": str(index), "prompt": f"Preserve requirement {index}. " + "repeat " * 600,
                                    "message": "Implemented", "code": "# repeated source\n" * 200, "evidence": []})
        prompt = "Return 0 for the exact deadline."
        messages, receipt, checkpoint = intelligence.context(record, prompt, [])
        self.assertEqual(checkpoint["through"], 5)
        self.assertLess(receipt["compact"], receipt["full"])
        self.assertEqual(receipt["folded"], 5)
        self.assertEqual(len(record["turns"]), 7)
        self.assertIn(prompt, messages[-1]["content"])

    def test_provider_budget_and_counterfactual_are_separate(self):
        record = initial(TEMPLATES[0], "Token accounting")
        _, comparison, _ = intelligence.context(record, "Implement solve.", [])
        record["turns"] = [{"model": intelligence.MODEL, "stage": "debug",
                            "usage": {"input": comparison["compact"] + 100, "output": 260, "cached": 50},
                            "context": {**comparison, "full": comparison["compact"] + 90, "saved": 90}}]
        measured = grading.token_metrics(record)
        self.assertEqual(measured["total"], comparison["compact"] + 100 + 260)
        self.assertEqual(measured["estimated_full_history_total"], measured["total"] + 90)
        self.assertEqual(measured["cache_hits"], 50)
        quote = intelligence.budget_quote(record, comparison, measured["total"])
        self.assertGreaterEqual(quote["input_reserve"], comparison["compact"] + 132)
        self.assertLessEqual(quote["input_reserve"] + quote["completion_cap"], quote["remaining"])
        self.assertFalse(intelligence.budget_quote(record, comparison, record["challenge"]["budget"])["can_send"])

    def test_submission_recovers_a_saved_revision_and_protects_the_finish(self):
        key = self.sid.rsplit("/", 1)[-1]
        code = TEMPLATES[0]["reference"]
        build = self.apply_ai(code)
        draft = {"revision_id": build["revisions"][-1]["id"], "stage": "build", "request_id": str(uuid.uuid4())}
        adapter = runner.initial_adapter("python")

        def evaluate(source, repair, cases, language):
            self.assertEqual(source, code)
            return [{**case, "actual": case["expected"], "error": None, "passed": repair == adapter} for case in cases]

        with patch("api.main.schedule_submission"):
            waiting = self.client.post(self.sid + "/submit", headers=self.headers, json=draft).json()
        self.assertTrue(waiting["busy"])
        self.assertEqual(waiting["code"], code)
        self.assertEqual(waiting["submission"], {"id": draft["request_id"], "state": "working"})

        saved = store.get("sessions", key)
        saved["operation"].update(worker="former-worker", until=time.time() - 1, attempts=1)
        self.assertTrue(store.save_session(saved))
        with (
            patch.object(runner, "evaluate", side_effect=evaluate) as runner_call,
            patch.object(grading, "laya_scores", return_value=({}, "review-required")),
        ):
            self.assertEqual(self.client.get(self.sid, headers=self.headers).status_code, 200)
            debug = self.client.get(self.sid, headers=self.headers).json()
            self.assertEqual((debug["stage"], debug["score"]["build"]), ("debug", 30))
            self.assertEqual(debug["submission"]["state"], "done")
            self.assertEqual(runner_call.call_count, 2)
            stale = self.client.put(self.sid + "/draft", headers=self.headers,
                                    json={"code": code, "adapter": adapter, "stage": "build"})
            self.assertEqual(stale.status_code, 409)
            repeated = self.client.post(self.sid + "/submit", headers=self.headers, json=draft)
            self.assertEqual(repeated.json()["stage"], "debug")
            self.assertEqual(runner_call.call_count, 2)

            forged = {"adapter": adapter, "stage": "debug", "request_id": str(uuid.uuid4())}
            denied = self.client.post(self.sid + "/submit?final=true", headers=self.headers, json=forged)
            self.assertEqual(denied.status_code, 409)
            self.assertIn("read-only", denied.json()["detail"])
            applied = self.apply_ai(adapter, "Fix the adapter.")
            repair = {"revision_id": applied["revisions"][-1]["id"], "stage": "debug", "request_id": str(uuid.uuid4())}
            with patch("api.main.schedule_submission"):
                waiting = self.client.post(self.sid + "/submit?final=true", headers=self.headers, json=repair).json()
            self.assertEqual(waiting["code"], code)
            self.assertEqual(waiting["adapter"], adapter)
            saved = store.get("sessions", key)
            saved["deadline"] = time.time() - 1
            self.assertTrue(store.save_session(saved))
            self.client.get(self.sid, headers=self.headers)
            done = self.client.get(self.sid, headers=self.headers).json()
            self.assertEqual((done["stage"], done["score"]["debug"]), ("complete", 20))
            self.assertEqual(done["submission"], {"id": repair["request_id"], "state": "done"})
            self.assertFalse(done["busy"])
            self.assertEqual(sum(event["type"] == "Assessment completed" for event in done["events"]), 1)

    def test_candidate_code_can_only_change_by_applying_a_proposal(self):
        initial_view = self.client.get(self.sid, headers=self.headers).json()
        forged = {"code": TEMPLATES[0]["reference"], "stage": "build"}
        for response in (
            self.client.put(self.sid + "/draft", headers=self.headers, json=forged),
            self.client.post(self.sid + "/submit", headers=self.headers,
                             json={**forged, "request_id": str(uuid.uuid4())}),
        ):
            self.assertEqual(response.status_code, 409)
            self.assertIn("read-only", response.json()["detail"])
        quote = lambda data: self.client.post(self.sid + "/estimate", headers=self.headers, json=data).json()
        self.assertEqual(quote({"prompt": "Implement this."}), quote({**forged, "prompt": "Implement this."}))
        applied = self.apply_ai(forged["code"])
        stale = self.client.post(self.sid + "/submit", headers=self.headers,
                                 json={"revision_id": initial_view["revisions"][-1]["id"],
                                       "stage": "build", "request_id": str(uuid.uuid4())})
        self.assertEqual(stale.status_code, 409)
        current = self.client.get(self.sid, headers=self.headers).json()
        self.assertEqual(current["code"], applied["code"])
        self.assertEqual([item["source"] for item in current["revisions"]], ["starter", "AI proposal"])
        self.assertFalse(current["busy"])

    def test_runner_failure_retries_then_unlocks_with_the_submitted_code(self):
        key = self.sid.rsplit("/", 1)[-1]
        applied = self.apply_ai("def solve(*args): return None")
        payload = {"revision_id": applied["revisions"][-1]["id"], "stage": "build", "request_id": str(uuid.uuid4())}
        with patch.object(runner, "evaluate", side_effect=runner.RunnerError("test runner offline")) as failed:
            accepted = self.client.post(self.sid + "/submit?final=true", headers=self.headers, json=payload).json()
            self.assertTrue(accepted["busy"])
            queued = store.get("sessions", key)
            self.assertEqual(queued["operation"]["attempts"], 1)
            queued["operation"]["until"] = 0
            self.assertTrue(store.save_session(queued))
            self.client.get(self.sid, headers=self.headers)
            status = self.client.get(self.sid, headers=self.headers).json()
            self.assertFalse(status["busy"])
            self.assertEqual(status["stage"], "build")
            self.assertEqual(status["submission"]["state"], "failed")
            self.assertEqual(status["code"], applied["code"])
            self.assertEqual(failed.call_count, 2)

    @unittest.skipUnless(os.getenv("TEST_DOCKER") == "1", "Enable integration runner with TEST_DOCKER=1")
    def test_real_build_debug_export_and_review(self):
        code = TEMPLATES[0]["reference"]
        bad = "def solve(retry_at, now, attempts_remaining):\n    return None"
        client = self.client
        post = lambda action: client.post(self.sid + action, headers=self.headers)
        self.apply_ai(bad)
        failed = post("/run").json()
        self.assertLess(failed["published_runs"][-1]["counts"]["passed"], 4)
        self.apply_ai(code, "Complete it.")
        injected = post("/submit").json()
        self.assertEqual(injected["stage"], "debug")
        self.assertEqual(injected["score"]["build"], 30)
        self.assertLess(injected["published_runs"][-1]["counts"]["passed"], 4)
        self.assertEqual(client.get(self.sid, headers=self.headers).json()["code"], code)
        failure_id = next(row["id"] for row in injected["published_runs"][-1]["cases"] if not row["passed"])
        payload = {"prompt": "The Due now test failed: actual None instead of expected 0. Change only the adapter and preserve exhausted retries.",
                   "evidence_id": failure_id, "request_id": "repair"}
        with patch.object(intelligence, "generate", return_value=("Preserve zero.", runner.initial_adapter("python"), {"input": 420, "output": 80, "cached": 10})) as generator:
            repaired = client.post(self.sid + "/prompt", headers=self.headers, json=payload)
            self.assertEqual(repaired.status_code, 200, repaired.text)
            turn = repaired.json()["turns"][-1]
            self.assertEqual(turn["stage"], "debug")
            self.assertNotIn("context", turn)
            self.assertEqual(turn["usage"], {"input": 420, "output": 80})
            self.assertEqual(turn["evidence"][0]["run_id"], injected["published_runs"][-1]["id"])
            self.assertEqual(repaired.json()["used"], 800)
            self.assertEqual(client.post(self.sid + "/prompt", headers=self.headers, json=payload).json()["used"], 800)
            generator.assert_called_once()
            self.assertIn('"editable_file": "adapter"', generator.call_args.args[0][-1]["content"])
        applied = post("/apply/" + turn["id"])
        self.assertEqual(applied.status_code, 200)
        self.assertEqual(applied.json()["code"], code)
        with patch.object(grading, "laya_scores", return_value=({}, "review-required")):
            complete = post("/submit").json()
        self.assertEqual(complete["stage"], "complete")
        self.assertEqual(complete["score"]["debug"], 20)
        self.assertEqual(sum(event["type"] == "Regression injected" for event in complete["events"]), 1)
        self.assertNotIn("debug_results", complete)
        auth = {"X-Workspace-Key": "local-integration-test"}
        reviewer = client.get("/v1/evaluation/" + complete["id"], headers=auth).json()
        self.assertIn("saved", reviewer["turns"][-1]["context"])
        self.assertEqual(reviewer["token_metrics"]["cache_hits"], 10)
        edited = client.put("/v1/evaluation/" + complete["id"] + "/rubric/contract", headers=auth,
                            json={"level": 1, "reason": "The evaluator observed partial evidence."}).json()
        self.assertEqual(edited["score"]["total"], 65)
        self.assertEqual(edited["score"]["rubric"][0]["original"]["points"], 0)
        response = client.get("/v1/evaluation/export.xlsx", headers=auth)
        workbook = load_workbook(io.BytesIO(response.content))
        self.assertEqual(workbook.sheetnames, ["Scorecards", "Token analytics", "Rubric evidence"])
        self.assertEqual(workbook["Scorecards"]["H2"].value, 65)
        self.assertEqual(workbook["Token analytics"]["K4"].value, "debug")
        self.assertEqual(workbook["Rubric evidence"]["N6"].value, "Due now")

    @unittest.skipUnless(os.getenv("TEST_DOCKER") == "1", "Enable integration runner with TEST_DOCKER=1")
    def test_javascript_runner(self):
        rows = runner.evaluate("function solve(a, b) { return a + b; }", runner.initial_adapter("javascript"),
                               [{"id": "sum", "name": "Sum", "args": [4, 7], "expected": 11}], "javascript")
        self.assertTrue(rows[0]["passed"], rows)
        rows = runner.evaluate("function solve(a, b) { return a + b; }",
                               "function solve() { return 0; }\nfunction postprocess(result) { return result; }",
                               [{"id": "sum", "name": "Sum", "args": [4, 7], "expected": 11}], "javascript")
        self.assertTrue(rows[0]["passed"], rows)

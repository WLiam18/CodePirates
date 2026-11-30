import io
import os
import tempfile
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

    @unittest.skipUnless(os.getenv("TEST_DOCKER") == "1", "Enable integration runner with TEST_DOCKER=1")
    def test_real_build_debug_export_and_review(self):
        code = TEMPLATES[0]["reference"]
        bad = "def solve(retry_at, now, attempts_remaining):\n    return None"
        client = self.client
        draft = lambda source, adapter="": client.put(self.sid + "/draft", headers=self.headers, json={"code": source, "adapter": adapter})
        post = lambda action: client.post(self.sid + action, headers=self.headers)
        self.assertEqual(draft(bad).status_code, 200)
        failed = post("/run").json()
        self.assertLess(failed["published_runs"][-1]["counts"]["passed"], 4)
        self.assertEqual(draft(code).status_code, 200)
        injected = post("/submit").json()
        self.assertEqual(injected["stage"], "debug")
        self.assertEqual(injected["score"]["build"], 30)
        self.assertLess(injected["published_runs"][-1]["counts"]["passed"], 4)
        self.assertEqual(draft(bad, injected["adapter"]).status_code, 200)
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
            self.assertEqual(repaired.json()["used"], 500)
            self.assertEqual(client.post(self.sid + "/prompt", headers=self.headers, json=payload).json()["used"], 500)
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
        self.assertIn("saved", reviewer["turns"][0]["context"])
        self.assertEqual(reviewer["token_metrics"]["cache_hits"], 10)
        edited = client.put("/v1/evaluation/" + complete["id"] + "/rubric/contract", headers=auth,
                            json={"level": 1, "reason": "The evaluator observed partial evidence."}).json()
        self.assertEqual(edited["score"]["total"], 65)
        self.assertEqual(edited["score"]["rubric"][0]["original"]["points"], 0)
        response = client.get("/v1/evaluation/export.xlsx", headers=auth)
        workbook = load_workbook(io.BytesIO(response.content))
        self.assertEqual(workbook.sheetnames, ["Scorecards", "Token analytics", "Rubric evidence"])
        self.assertEqual(workbook["Scorecards"]["H2"].value, 65)
        self.assertEqual(workbook["Token analytics"]["K2"].value, "debug")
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

import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from api import intelligence, runner, store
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
        self.assertEqual(client.post(self.sid + "/prompt", headers=self.headers, json={"prompt": "Fix it"}).status_code, 409)
        self.assertEqual(draft(code, runner.initial_adapter("python")).status_code, 200)
        complete = post("/submit").json()
        self.assertEqual(complete["stage"], "complete")
        self.assertEqual(complete["score"]["debug"], 20)
        self.assertEqual(sum(event["type"] == "Regression injected" for event in complete["events"]), 1)
        self.assertNotIn("debug_results", complete)
        auth = {"X-Workspace-Key": "local-integration-test"}
        edited = client.put("/v1/evaluation/" + complete["id"] + "/rubric/contract", headers=auth,
                            json={"level": 1, "reason": "The evaluator observed partial evidence."}).json()
        self.assertEqual(edited["score"]["total"], 55)
        self.assertEqual(edited["score"]["rubric"][0]["original"]["points"], 0)
        response = client.get("/v1/evaluation/export.xlsx", headers=auth)
        workbook = load_workbook(io.BytesIO(response.content))
        self.assertEqual(workbook.sheetnames, ["Scorecards", "Token analytics", "Rubric evidence"])
        self.assertEqual(workbook["Scorecards"]["H2"].value, 55)

    @unittest.skipUnless(os.getenv("TEST_DOCKER") == "1", "Enable integration runner with TEST_DOCKER=1")
    def test_javascript_runner(self):
        rows = runner.evaluate("function solve(a, b) { return a + b; }", runner.initial_adapter("javascript"),
                               [{"id": "sum", "name": "Sum", "args": [4, 7], "expected": 11}], "javascript")
        self.assertTrue(rows[0]["passed"], rows)

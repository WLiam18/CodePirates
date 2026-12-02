import io
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import httpx
from fastapi.testclient import TestClient
from openpyxl import load_workbook

from api import google_login, notifications, store
from api.main import app
from api.provision_admin import issue_admin_invitation
from test_placement import iso, xlsx


class ClientTrainingTests(unittest.TestCase):
    password = "Training-tests-only-123"

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        database = patch.multiple(store, SQLITE_PATH=Path(directory.name) / "test.sqlite", DATABASE_URL="")
        database.start()
        self.addCleanup(database.stop)
        env = patch.dict(os.environ, {
            "PROOFLOOP_PROXY_TOKEN": "",
            "PROOFLOOP_OPERATOR_ACCOUNT_ID": "",
            "GOOGLE_CLIENT_ID": "tests.apps.googleusercontent.com",
            "GOOGLE_CLIENT_SECRET": "tests-only",
            "PROOFLOOP_APP_ORIGIN": "https://proofloop.example",
            "RESEND_API_KEY": "",
            "RESEND_FROM": "",
            "BREVO_API_KEY": "",
            "BREVO_FROM": "",
        })
        env.start()
        self.addCleanup(env.stop)
        store.initialize()

    def client(self):
        client = TestClient(app, base_url="https://proofloop.example")
        self.addCleanup(client.close)
        return client

    def signup(self, client, email, token=""):
        return client.post("/v1/account/signup", json={
            "name": email.split("@")[0], "password": self.password, "email": email, "invitation": token,
        })

    def admin(self, name):
        client = self.client()
        email = name + "@example.test"
        token, _, _ = issue_admin_invitation(email, workspace=name)
        response = self.signup(client, email, token)
        self.assertEqual(response.status_code, 201, response.text)
        return client

    def callback(self, client, mode, email):
        started = client.post("/v1/account/google/start", json={"mode": mode, "next": "/join"})
        self.assertEqual(started.status_code, 200, started.text)
        state = parse_qs(urlsplit(started.json()["url"]).query)["state"][0]
        client.cookies.set(google_login.FLOW_COOKIE, state, path="/v1/auth/callback/google")
        with patch.object(google_login, "verify", return_value=(email + "-subject", email, "OAuth test account")):
            return client.get("/v1/auth/callback/google", params={"state": state, "code": "test"}, follow_redirects=False)

    def test_operator_only_setup_renews_initial_invite_and_exposes_no_client_records(self):
        operator_email = "operator@example.test"
        staff_browser = self.client()
        self.assertEqual(self.callback(staff_browser, "sign-up", operator_email).headers["location"], "/join")
        user = staff_browser.get("/v1/account").json()
        with patch.dict(os.environ, {"PROOFLOOP_OPERATOR_ACCOUNT_ID": user["id"]}):
            self.assertEqual(staff_browser.get("/v1/operations").status_code, 401)
            outsider = self.client()
            self.callback(outsider, "sign-up", "public@example.test")
            self.assertIn("operator_denied", self.callback(outsider, "operator", "public@example.test").headers["location"])
            self.assertEqual(outsider.get("/v1/operations").status_code, 401)
            operator = self.client()
            self.assertEqual(self.callback(operator, "operator", operator_email).headers["location"], "/operations")
            cookie = next(item for item in operator.cookies.jar if item.name == "proofloop_operations")
            self.assertEqual(cookie.path, "/api/v1/operations")
            operator.cookies.set(cookie.name, cookie.value, path="/v1/operations")
            self.assertEqual(operator.get("/v1/evaluation").status_code, 403)
            self.assertEqual(operator.get("/v1/training").status_code, 401)
            first = operator.post("/v1/operations/clients", json={"name": "Example Company", "email": "first@example.test"})
            self.assertEqual(first.status_code, 201, first.text)
            workspace = first.json()["id"]
            second = operator.post(f"/v1/operations/clients/{workspace}/invite", json={"email": "owner@example.test"})
            self.assertEqual(second.status_code, 201, second.text)
            self.assertEqual(self.signup(self.client(), "first@example.test", first.json()["token"]).status_code, 400)
            owner = self.client()
            accepted = self.signup(owner, "owner@example.test", second.json()["token"])
            self.assertEqual((accepted.json()["role"], accepted.json()["workspace_id"]), ("admin", workspace))
            renamed = owner.put("/v1/team/workspace", json={"name": "Example Learning Hub"})
            self.assertEqual((renamed.json()["workspace"], renamed.json()["workspace_id"]), ("Example Learning Hub", workspace))
            self.assertEqual(outsider.put("/v1/team/workspace", json={"name": "Unexpected rename"}).status_code, 403)
            self.assertEqual(owner.get("/v1/operations").status_code, 401)
            self.assertEqual(operator.post(f"/v1/operations/clients/{workspace}/invite",
                                           json={"email": "new@example.test"}).status_code, 409)
            dashboard = operator.get("/v1/operations").json()
            self.assertTrue(dashboard["clients"][0]["has_admin"])
            self.assertEqual(dashboard["clients"][0]["organization"], "Example Company")
            self.assertEqual(dashboard["clients"][0]["name"], "Example Learning Hub")
            self.assertEqual(len(dashboard["audit"]), 2)
            self.assertNotIn("owner@example.test", json.dumps(dashboard))
            self.assertEqual(operator.post("/v1/operations/logout").status_code, 204)
            self.assertEqual(operator.get("/v1/operations").status_code, 401)

    def test_training_rounds_reuse_roster_and_a_signed_in_learner(self):
        owner = self.admin("client-one")
        other = self.admin("client-two")
        learner, other_learner = self.client(), self.client()
        self.signup(learner, "employee@example.test")
        learner_account = learner.get("/v1/account").json()
        self.signup(other_learner, "other@example.test")
        created = owner.post("/v1/training", data={"name": "Engineering bootcamp"},
                             files={"file": xlsx([("Sam", "employee@example.test", "Engineering", "E-1")])})
        self.assertEqual(created.status_code, 201, created.text)
        cohort = created.json()["id"]
        self.assertEqual(other.get(f"/v1/training/{cohort}").status_code, 404)
        self.assertEqual(other.get(f"/v1/training/{cohort}/progress.xlsx").status_code, 404)
        self.assertEqual(learner.get(f"/v1/training/{cohort}").status_code, 403)
        progress = []
        for title, score in (("Baseline", 30), ("Follow-up", 50)):
            now = int(time.time())
            schedule = {"name": title, "challenge_id": "retry-scheduler", "opens": iso(now + 120), "closes": iso(now + 9500)}
            planned = owner.post(f"/v1/training/{cohort}/rounds", json=schedule)
            self.assertEqual(planned.status_code, 201, planned.text)
            day = planned.json()["id"]
            self.assertEqual(other.post(f"/v1/training/{cohort}/rounds", json=schedule).status_code, 404)
            code = owner.get("/v1/drives/" + day).json()["roster"][0]["code"]
            with store.db() as connection:
                offset = 1 if title == "Baseline" else 0
                connection.execute(store.sql("UPDATE drives SET opens = ? WHERE id = ?"), (now - 5 - offset, day))
            self.assertEqual(owner.get("/v1/drives").json(), [])
            anonymous = self.client()
            info = anonymous.post("/v1/check-in", json={"code": code}).json()
            self.assertFalse(info["can_start"])
            self.assertIsNone(info["candidate"])
            self.assertEqual(anonymous.post("/v1/check-in/begin", json={"code": code}).status_code, 401)
            self.assertEqual(other_learner.post("/v1/check-in/begin", json={"code": code}).status_code, 403)
            begin = learner.post("/v1/check-in/begin", json={"code": code})
            self.assertEqual(begin.status_code, 200, begin.text)
            attempt = begin.json()["session"]["id"]
            self.assertEqual(learner.post("/v1/check-in/begin", json={"code": code}).json()["session"]["id"], attempt)
            self.assertEqual(other_learner.get("/v1/candidate/attempts/" + attempt).status_code, 404)
            self.assertEqual(other.get("/v1/evaluation/" + attempt).status_code, 404)
            self.assertEqual(learner.get("/v1/candidate/attempts/" + attempt).status_code, 200)
            self.assertTrue(notifications.training_reminder_due(code.replace("-", "")))
            practice = learner.post("/v1/candidate/challenges/retry-scheduler").json()["session"]["id"]
            self.assertNotEqual(practice, attempt)
            record = store.get("sessions", attempt)
            record["stage"] = "complete"
            record["build_results"] = [{"weight": 1, "passed": True}]
            if score == 50:
                record["debug_results"] = [{"weight": 1, "passed": True}]
            self.assertTrue(store.save_session(record))
            self.assertFalse(notifications.training_reminder_due(code.replace("-", "")))
            progress.append(attempt)
        self.assertEqual(len(learner.get("/v1/candidate").json()["training"]), 2)
        claimed = learner.get("/v1/account").json()
        self.assertEqual((claimed["role"], claimed["workspace_id"]),
                         ("candidate", learner_account["workspace_id"]))
        self.assertNotEqual(claimed["workspace_id"], owner.get("/v1/account").json()["workspace_id"])
        report = owner.get(f"/v1/training/{cohort}").json()
        self.assertEqual(report["learners"][0]["employee_id"], "E-1")
        self.assertEqual({row["session_id"]: row["score"] for row in report["learners"][0]["results"]},
                         {progress[0]: 30, progress[1]: 50})
        self.assertEqual(sum(row["completed"] for row in report["rounds"]), 2)
        exported = owner.get(f"/v1/training/{cohort}/progress.xlsx")
        workbook = load_workbook(io.BytesIO(exported.content), read_only=True)
        self.addCleanup(workbook.close)
        self.assertEqual(workbook.active.max_row, 3)

        direct = owner.post("/v1/assessments", json={"name": "Sam", "email": "employee@example.test",
                                                   "challenge_id": "retry-scheduler"})
        self.assertEqual(direct.status_code, 201, direct.text)
        now = int(time.time())
        placement = owner.post("/v1/drives", data={"name": "Hiring batch", "opens": iso(now + 120),
                               "closes": iso(now + 9500), "challenge_ids": ["retry-scheduler"]},
                               files={"file": xlsx([("Sam", "employee@example.test", "Engineering", "E-1")])})
        self.assertEqual(placement.status_code, 201, placement.text)
        placement_id = placement.json()["id"]
        with store.db() as connection:
            connection.execute(store.sql("UPDATE drives SET opens = ? WHERE id = ?"), (now - 5, placement_id))
        expected = {"cohort": set(progress)}
        for kind, campaign in (("individual", direct.json()["id"]), ("placement", placement_id)):
            code = owner.get("/v1/drives/" + campaign).json()["roster"][0]["code"]
            started = self.client().post("/v1/check-in/begin", json={"code": code})
            self.assertEqual(started.status_code, 200, started.text)
            expected[kind] = {started.json()["session"]["id"]}
        path = "/v1/evaluation"
        for kind, ids in expected.items():
            rows = owner.get(path, params={"source": kind}).json()
            self.assertEqual({row["id"] for row in rows}, ids)
            self.assertEqual({row["report"]["source"] for row in rows}, {kind})
        scope = {"source": "cohort", "group_id": cohort}
        self.assertEqual({row["id"] for row in owner.get(path, params=scope).json()}, set(progress))
        self.assertEqual(other.get(path, params=scope).json(), [])
        self.assertEqual(owner.get(path, params={**scope, "group_id": placement_id}).json(), [])
        sheets = load_workbook(io.BytesIO(owner.get(path + "/export.xlsx", params=scope).content), read_only=True)
        self.addCleanup(sheets.close)
        exports = list(sheets["Scorecards"].values)
        self.assertEqual(len(exports), 3)
        self.assertEqual({row[-3] for row in exports[1:]}, {"Training cohort"})
        self.assertEqual({row[-2] for row in exports[1:]}, {"Engineering bootcamp"})
        self.assertEqual({row[-1] for row in exports[1:]}, {"Baseline", "Follow-up"})

    def test_team_admin_can_renew_cancel_and_revoke_only_own_evaluators(self):
        owner, outsider = self.admin("team-one"), self.admin("team-two")
        email = "reviewer@example.test"
        original = owner.post("/v1/team/invitations", json={"email": email}).json()["token"]
        self.assertEqual(owner.get("/v1/team/invitations").json(), [email])
        renewed = owner.post("/v1/team/invitations", json={"email": email}).json()["token"]
        self.assertEqual(self.signup(self.client(), email, original).status_code, 400)
        self.assertEqual(owner.post("/v1/team/invitations/cancel", json={"email": email}).status_code, 204)
        self.assertEqual(self.signup(self.client(), email, renewed).status_code, 400)
        token = owner.post("/v1/team/invitations", json={"email": email}).json()["token"]
        evaluator = self.client()
        member = self.signup(evaluator, email, token).json()
        path = "/v1/team/members/" + member["id"]
        self.assertEqual(evaluator.delete(path).status_code, 403)
        self.assertEqual(outsider.delete(path).status_code, 404)
        self.assertEqual(owner.delete(path).status_code, 204)
        self.assertEqual(evaluator.get("/v1/account").status_code, 401)
        relogged = evaluator.post("/v1/account/login", json={"email": email, "password": self.password}).json()
        self.assertEqual((relogged["role"], relogged["workspace"]), ("candidate", "Personal practice"))

    def test_brevo_adapter_delivers_qr_attachment_with_private_link(self):
        with patch.dict(os.environ, {"BREVO_API_KEY": "key-for-tests", "BREVO_FROM": "ProofLoop <sender@example.test>"}):
            self.assertEqual(notifications.mail_mode(), "live")
            now = int(time.time())
            with store.db() as connection:
                self.assertTrue(notifications.schedule_invitation(connection, "TEST-PRIVATE-CODE", {
                    "email": "participant@example.test", "name": "Sam",
                }, "Baseline", now, now + 400, cohort="Training and QA"))
            received = []
            original = httpx.Client
            transport = httpx.MockTransport(lambda req: received.append(req) or httpx.Response(201, json={"messageId": "test"}))
            with patch.object(notifications.httpx, "Client", side_effect=lambda **kw: original(transport=transport, **kw)):
                self.assertEqual(notifications.drain(), 1)
                self.assertEqual(notifications.drain(), 0)
            payload = json.loads(received[0].content)
            self.assertEqual(received[0].url.host, "api.brevo.com")
            self.assertEqual(payload["to"], [{"email": "participant@example.test"}])
            self.assertEqual(payload["attachment"][0]["name"], "proofloop-check-in.png")
            self.assertNotIn("cid:", payload["htmlContent"])
            self.assertIn("/join#code=TEST-PRIVATE-CODE", payload["textContent"])
            self.assertEqual(len(payload["headers"]["IdempotencyKey"]), 64)

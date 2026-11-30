import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from api import intelligence, races, runner, store
from api.main import app


DETAILED_PROMPT = (
    "Implement solve(capacity, events) in Python. Start full and process events in order. "
    "Positive events draw charge. If a draw exceeds remaining charge, stop without applying it. "
    "Negative events recharge, capped at capacity. Zero does nothing. Return a two-item list "
    "[zero-based failure index, remaining charge], or [-1, charge] after success."
)


class RaceTests(unittest.TestCase):
    def test_room_permissions_score_receipts_and_live_results(self):
        clock = SimpleNamespace(now=100.0)
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.multiple(store, SQLITE_PATH=Path(folder) / "race.sqlite", DATABASE_URL=""),
            patch.dict(os.environ, {"GROQ_API_KEY": "race-test-fixture"}),
            patch.object(races, "time", SimpleNamespace(time=lambda: clock.now, monotonic=races.time.monotonic)),
            TestClient(app) as client,
        ):
            room_reply = client.post("/v1/races", json={"name": "Nightshift"})
            self.assertEqual(room_reply.status_code, 201)
            host = room_reply.json()
            url = "/v1/races/" + host["room"]["code"]
            host_token = {"X-Race-Token": host["token"]}
            self.assertEqual(client.get(url).status_code, 401)
            self.assertEqual(client.post(url + "/start", headers=host_token).status_code, 409)

            guest = client.post(url + "/join", json={"name": "Overclock"}).json()
            guest_token = {"X-Race-Token": guest["token"]}
            self.assertEqual(client.post(url + "/start", headers=guest_token).status_code, 403)
            self.assertEqual(client.post(url + "/start", headers=host_token).json()["state"], "countdown")
            self.assertIsNone(client.get(url, headers=guest_token).json()["brief"])
            self.assertEqual(client.post(url + "/join", json={"name": "Latecomer"}).status_code, 409)

            clock.now += 3
            payload = {"prompt": DETAILED_PROMPT, "request_id": "nightshift-01"}
            with patch.object(intelligence, "generate", side_effect=intelligence.AIError("Busy", 429, {"Retry-After": "12"})):
                busy = client.post(url + "/prompts", headers=host_token, json=payload)
                self.assertEqual(busy.status_code, 429)
                self.assertEqual(busy.headers["Retry-After"], "12")
                self.assertEqual(busy.headers["X-ProofLoop-API"], "1")
            recovered = client.get(url, headers=host_token).json()["you"]
            self.assertFalse(recovered["judging"])
            self.assertEqual(recovered["attempts"], [])

            receipt = {"input": 80, "output": 50}
            results = [{**case, "passed": True, "error": None, "actual": case["expected"]} for case in races.CASES]
            with (
                patch.object(intelligence, "generate", return_value=("Relay solution", "def solve(): ...", receipt)) as generate,
                patch.object(runner, "evaluate", return_value=results),
            ):
                response = client.post(url + "/prompts", headers=host_token, json=payload)
                self.assertEqual(response.status_code, 200)
                attempt = response.json()["you"]["attempts"][0]
                self.assertEqual(attempt["score"], 100)
                self.assertEqual(attempt["tokens"], 130)
                self.assertEqual(len(attempt["checks"]), 3)
                self.assertEqual(attempt["prompt"], DETAILED_PROMPT)
                self.assertNotIn(DETAILED_PROMPT, str(generate.call_args.args[0][0]["content"]))
                self.assertEqual(client.post(url + "/prompts", headers=host_token, json=payload).status_code, 200)
                self.assertEqual(generate.call_count, 1)
                clock.now += 1
                other = client.post(url + "/prompts", headers=guest_token, json={**payload, "request_id": "overclock-01"}).json()
                self.assertEqual(other["players"][0]["name"], "Nightshift")
                self.assertNotIn("attempts", other["players"][0])

            self.assertEqual(client.post(url + "/lock", headers=host_token).json()["state"], "racing")
            self.assertEqual(client.post(url + "/lock", headers=guest_token).json()["state"], "results")
            with client.stream("GET", url + "/events", headers=host_token) as stream:
                self.assertIn("text/event-stream", stream.headers["content-type"])
                frame = next(stream.iter_lines())
                scoreboard = json.loads(frame.removeprefix("data: "))
                self.assertEqual(scoreboard["state"], "results")
                self.assertEqual(scoreboard["players"][0]["name"], "Nightshift")
                self.assertEqual(len(scoreboard["you"]["attempts"]), 1)

            clock.now += races.ROOM_SECONDS
            self.assertEqual(client.get(url, headers=host_token).status_code, 410)

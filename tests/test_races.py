import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

from api import races, store
from api.circuit_questions import QUESTIONS
from api.main import app


class RaceTests(unittest.TestCase):
    def test_solo_questions_teach_three_distinct_skills(self):
        tutorial = TestClient(app).get("/v1/races/tutorial").json()
        self.assertEqual(len(tutorial), 3)
        self.assertEqual(len({gate["skill"] for gate in tutorial}), len(tutorial))
        for gate in tutorial:
            self.assertEqual(sorted(option["points"] for option in gate["choices"]), [0, 10, 20])
            self.assertTrue(all(option["feedback"] for option in gate["choices"]))

    def test_two_seat_room_persists_and_scores_only_closed_gates(self):
        clock = SimpleNamespace(now=100.0)
        with (
            tempfile.TemporaryDirectory() as folder,
            patch.multiple(store, SQLITE_PATH=Path(folder) / "race.sqlite", DATABASE_URL=""),
            patch.object(races, "time", SimpleNamespace(time=lambda: clock.now, monotonic=races.time.monotonic)),
            TestClient(app) as client,
        ):
            created = client.post("/v1/races", json={"name": "Nightshift", "car": "formula"})
            self.assertEqual(created.status_code, 201)
            host = created.json()
            url = "/v1/races/" + host["room"]["code"]
            host_token = {"X-Race-Token": host["token"]}
            self.assertEqual(client.get(url).status_code, 401)
            self.assertEqual(client.post(url + "/start", headers=host_token).status_code, 409)

            guest = client.post(url + "/join", json={"name": "Overclock", "car": "wedge"}).json()
            guest_token = {"X-Race-Token": guest["token"]}
            self.assertEqual(client.post(url + "/join", json={"name": "Third", "car": "formula"}).status_code, 409)
            self.assertEqual(client.post(url + "/start", headers=guest_token).status_code, 403)
            updated = client.post(url + "/car", headers=guest_token, json={"car": "rally"}).json()
            self.assertEqual(updated["players"][1]["car"], "rally")

            # A fresh connection with the saved seat still has host privileges.
            restored = client.get(url, headers=host_token).json()
            self.assertEqual(restored["you"]["id"], restored["host"])
            self.assertEqual(restored["players"][1]["name"], "Overclock")
            self.assertEqual(restored["players"][1]["car"], "rally")
            started = client.post(url + "/start", headers=host_token).json()
            self.assertEqual(started["state"], "countdown")
            self.assertIsNone(started["gate"])
            self.assertEqual(client.post(url + "/car", headers=guest_token, json={"car": "wedge"}).status_code, 409)
            self.assertEqual(client.post(url + "/answer", headers=host_token, json={"gate": 0, "choice": 0}).status_code, 409)

            for index, authored in enumerate(QUESTIONS):
                clock.now = started["starts"] + races.gate_opens(index) + .1
                host_view = client.get(url, headers=host_token).json()
                guest_view = client.get(url, headers=guest_token).json()
                self.assertEqual(host_view["gate"], guest_view["gate"])
                self.assertEqual(host_view["gate"]["index"], index)
                self.assertEqual(set(host_view["gate"]), {"index", "skill", "task", "closes", "choices"})
                best = host_view["gate"]["choices"].index(authored["choices"][0]["text"])
                middle = host_view["gate"]["choices"].index(authored["choices"][1]["text"])

                answer = {"gate": index, "choice": best}
                self.assertEqual(client.post(url + "/answer", headers=host_token, json=answer).status_code, 200)
                self.assertEqual(client.post(url + "/answer", headers=host_token, json=answer).status_code, 200)
                self.assertEqual(client.post(url + "/answer", headers=host_token, json={**answer, "choice": middle}).status_code, 409)
                view = client.get(url, headers=guest_token).json()
                self.assertTrue(view["players"][0]["answered"])
                self.assertEqual(view["players"][0]["score"], index * 20)
                self.assertIsNone(view["you"]["locked_choice"])
                if index < 4:
                    self.assertEqual(client.post(url + "/answer", headers=guest_token,
                                                 json={"gate": index, "choice": middle}).status_code, 200)

                clock.now = started["starts"] + races.gate_closes(index) + .1
                if index == 4:
                    self.assertEqual(client.post(url + "/answer", headers=guest_token,
                                                 json={"gate": index, "choice": best}).status_code, 409)
                closed = client.get(url, headers=guest_token).json()
                self.assertEqual(closed["players"][0]["boosts"], [20] * (index + 1))
                self.assertIn("feedback", closed["you"]["receipts"][-1])
                self.assertNotIn("receipts", closed["players"][0])

            clock.now = started["starts"] + races.TIMING["duration"]
            with client.stream("GET", url + "/events", headers=host_token) as stream:
                self.assertIn("text/event-stream", stream.headers["content-type"])
                scoreboard = json.loads(next(stream.iter_lines()).removeprefix("data: "))
            self.assertEqual(scoreboard["state"], "results")
            self.assertEqual(scoreboard["winners"], [started["host"]])
            self.assertEqual([driver["score"] for driver in scoreboard["players"]], [100, 40])

            clock.now += races.ROOM_SECONDS
            self.assertEqual(client.get(url, headers=host_token).status_code, 410)

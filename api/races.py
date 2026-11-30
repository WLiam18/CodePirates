"""Prompt Circuit rooms and scoring. Each room is durable with optimistic updates."""
import asyncio
import json
import os
import re
import secrets
import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from . import accounts, intelligence, runner, store

router = APIRouter(prefix="/v1/races")
RaceToken = Annotated[str | None, Header(alias="X-Race-Token")]
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
ROUND_SECONDS = 150
ATTEMPTS = 3
ROOM_SECONDS = 7200
COLORS = ("lime", "violet", "coral", "sky", "gold", "mint")
BRIEF = (
    "Write a prompt that guides the AI to implement solve(capacity, events) in Python. "
    "Start with a full battery. Process the integer events in order. A positive event draws that much power. "
    "If the draw exceeds the remaining charge, stop without applying it. A negative event recharges its absolute "
    "amount, capped at capacity. Zero changes nothing. Return a two-item list [failure_index, charge] using "
    "a zero-based failure index, or -1 if every event was processed. An exact draw is allowed."
)
CASES = [
    {"id": "stop", "name": "Blackout", "args": [4, [3, 2, -8]], "expected": [1, 1]},
    {"id": "cap", "name": "Recharge cap", "args": [6, [-2, 6, -9]], "expected": [-1, 6]},
    {"id": "exact", "name": "Exact draw", "args": [5, [5, 0, -2, 2]], "expected": [-1, 0]},
    {"id": "empty", "name": "Hidden checkpoint", "args": [8, []], "expected": [-1, 8], "hidden": True},
    {"id": "zero", "name": "Hidden checkpoint", "args": [0, [0, -8, 1]], "expected": [2, 0], "hidden": True},
    {"id": "order", "name": "Hidden checkpoint", "args": [7, [7, -4, 3, -2, 2, 3]], "expected": [5, 1], "hidden": True},
]
SIGNALS = (
    ("Function contract", ("\\bsolve\\b", "\\bcapacity\\b", "\\bevents\\b")),
    ("Starting state and order", ("full|start.{0,45}capacity|charge\\s*=\\s*capacity", "sequence|in order|for each|iterat|one by one")),
    ("Draw and recharge", ("positive|>\\s*0", "negative|<\\s*0", "draw|subtract|decreas|consume", "recharg|add|increas")),
    ("Recharge cap", ("\\bcapacity\\b", "cap(ped)? at|clamp|cannot exceed|never exceed|at most|min\\s*\\(|up to capacity")),
    ("Blackout rule", ("exceeds?|greater than|\\s>\\s|insufficient|more than|not enough", "stop|break|return immediately|abort", "before|unchanged|without|do not deduct|unmodified")),
    ("Return values", ("zero[- ]based|0[- ]based|enumerate|starts?(?: at| from)? 0", "-1", "remaining|charge|battery", "list|pair|two[- ](item|element)|\\[")),
)

class RacerName(BaseModel):
    name: str = Field(max_length=24)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value):
        name = " ".join(value.split())
        if not 2 <= len(name) <= 24:
            raise ValueError("Enter a callsign with 2–24 characters.")
        return name


class RacePrompt(BaseModel):
    prompt: str = Field(min_length=8, max_length=1600)
    request_id: str = Field(pattern=r"^[A-Za-z0-9-]{8,60}$")

    @field_validator("prompt")
    @classmethod
    def normalize_prompt(cls, value):
        value = value.strip()
        if len(value) < 8:
            raise ValueError("Explain what the assistant should build.")
        return value


def score_prompt(prompt):
    return [{"label": label, "points": 10 if all(re.search(p, prompt.casefold()) for p in patterns) else 0}
            for label, patterns in SIGNALS]


def seat(name, color):
    token = secrets.token_urlsafe(32)
    return {"id": uuid.uuid4().hex, "name": name, "color": color, "token": accounts.digest(token),
            "locked": False, "attempts": [], "pending": None}, token


def participant(room, token):
    if not token or len(token) > 100:
        raise HTTPException(401, "Join this room to continue.")
    identity = accounts.digest(token)
    player = next((p for p in room["players"] if secrets.compare_digest(p["token"], identity)), None)
    if not player:
        raise HTTPException(403, "This race seat is no longer available.")
    return player


def load_room(code):
    with store.db() as conn:
        row = conn.execute(store.sql("SELECT data, revision FROM race_rooms WHERE code = ?"), (code.upper(),)).fetchone()
    if not row:
        raise HTTPException(404, "Room not found. Check your race code.")
    room = json.loads(row[0])
    if time.time() >= room["created"] + ROOM_SECONDS:
        raise HTTPException(410, "This race room has expired.")
    return room, row[1]


def mutate(code, edit):
    for _ in range(12):
        room, revision = load_room(code)
        result, changed = edit(room)
        if not changed:
            return room, revision, result
        with store.db() as conn:
            written = conn.execute(store.sql("""
                UPDATE race_rooms SET data = ?, revision = revision + 1 WHERE code = ? AND revision = ?
            """), (json.dumps(room), room["code"], revision)).rowcount
        if written:
            return room, revision + 1, result
    raise HTTPException(409, "The room changed. Try again.")


def pending(player, now):
    return player["pending"] and player["pending"]["expires"] > now


def phase(room, now):
    if room["starts"] is None:
        return "lobby"
    if now < room["starts"]:
        return "countdown"
    if now >= room["deadline"] or all(p["locked"] for p in room["players"]):
        return "judging" if any(pending(p, now) for p in room["players"]) else "results"
    return "racing"


def best(player):
    return min(player["attempts"], key=lambda row: (-row["score"], row["submitted"]), default=None)


def event(room, label, player=None, score=None):
    room["events"].append({"id": uuid.uuid4().hex[:10], "type": label, "name": player["name"] if player else None, "score": score})
    room["events"] = room["events"][-10:]


def view(room, revision, player, now=None):
    now = time.time() if now is None else now
    state = phase(room, now)
    competitors = []
    for racer in room["players"]:
        result = best(racer)
        competitors.append({"id": racer["id"], "name": racer["name"], "color": racer["color"],
                            "score": result["score"] if result else None, "passed": result["passed"] if result else 0,
                            "tries": len(racer["attempts"]), "locked": racer["locked"],
                            "judging": bool(pending(racer, now)),
                            "submitted": result["submitted"] if result else None})
    if state != "lobby":
        competitors.sort(key=lambda r: (r["score"] is None, -(r["score"] or 0), r["submitted"] or now))
    return {"code": room["code"], "sequence": revision, "state": state, "now": now, "starts": room["starts"],
            "deadline": room["deadline"], "duration": ROUND_SECONDS, "host": room["host"],
            "max_players": len(COLORS), "players": competitors, "events": room["events"],
            "test_total": len(CASES), "has_provider": bool(os.getenv("GROQ_API_KEY")),
            "brief": {"title": "Midnight Relay", "description": BRIEF,
                      "examples": [c for c in CASES if not c.get("hidden")]}
                     if state not in ("lobby", "countdown") else None,
            "you": {"id": player["id"], "attempts": player["attempts"], "locked": player["locked"],
                    "judging": bool(pending(player, now)), "attempt_limit": ATTEMPTS}}


@router.post("", status_code=201)
def create(payload: RacerName, request: Request):
    accounts.limit(request, "race-create", 8, 600)
    player, token = seat(payload.name, COLORS[0])
    for _ in range(8):
        code = "".join(secrets.choice(ALPHABET) for _ in range(6))
        room = {"code": code, "created": time.time(), "starts": None, "deadline": None, "host": player["id"],
                "players": [player], "events": []}
        event(room, "joined", player)
        with store.db() as conn:
            written = conn.execute(store.sql("INSERT INTO race_rooms (code, data) VALUES (?, ?) ON CONFLICT (code) DO NOTHING"),
                                   (code, json.dumps(room))).rowcount
        if written:
            return {"token": token, "room": view(room, 0, player)}
    raise HTTPException(503, "Could not create a room. Try again.")


@router.post("/{code}/join")
def join(code: str, payload: RacerName, request: Request):
    accounts.limit(request, "race-join", 24, 300)
    def edit(room):
        if room["starts"] is not None:
            raise HTTPException(409, "This race has already started.")
        players = room["players"]
        if len(players) >= len(COLORS):
            raise HTTPException(409, "This room is full.")
        if any(p["name"].casefold() == payload.name.casefold() for p in players):
            raise HTTPException(409, "Choose a different callsign.")
        player, token = seat(payload.name, COLORS[len(players)])
        players.append(player)
        event(room, "joined", player)
        return (player, token), True
    room, revision, (player, token) = mutate(code, edit)
    return {"token": token, "room": view(room, revision, player)}


@router.get("/{code}")
def snapshot(code: str, token: RaceToken = None):
    room, revision = load_room(code)
    return view(room, revision, participant(room, token))


@router.get("/{code}/events")
async def events(code: str, request: Request, token: RaceToken = None):
    initial = await asyncio.to_thread(snapshot, code, token)
    async def frames():
        payload = initial
        signature = None
        stop = time.monotonic() + 25
        heartbeat = 0.0
        while time.monotonic() < stop and not await request.is_disconnected():
            signature_now = (payload["sequence"], payload["state"], tuple(p["judging"] for p in payload["players"]))
            if signature != signature_now:
                yield "data: " + json.dumps(payload, separators=(",", ":")) + "\n\n"
                signature = signature_now
                heartbeat = time.monotonic()
            elif time.monotonic() - heartbeat >= 7:
                yield ": heartbeat\n\n"
                heartbeat = time.monotonic()
            if payload["state"] == "results":
                return
            await asyncio.sleep(0.55)
            try:
                payload = await asyncio.to_thread(snapshot, code, token)
            except HTTPException:
                return
    return StreamingResponse(frames(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"})


@router.post("/{code}/start")
def start(code: str, token: RaceToken = None):
    def edit(room):
        player = participant(room, token)
        if player["id"] != room["host"]:
            raise HTTPException(403, "Only the host can start the race.")
        if room["starts"] is not None:
            return player, False
        if len(room["players"]) < 2:
            raise HTTPException(409, "Invite at least one racer first.")
        if not os.getenv("GROQ_API_KEY"):
            raise HTTPException(503, "Live race generation is unavailable. Try again later.")
        room["starts"] = time.time() + 3
        room["deadline"] = room["starts"] + ROUND_SECONDS
        event(room, "started")
        return player, True
    room, revision, player = mutate(code, edit)
    return view(room, revision, player)


@router.post("/{code}/lock")
def lock_score(code: str, token: RaceToken = None):
    def edit(room):
        player = participant(room, token)
        if player["locked"]:
            return player, False
        if phase(room, time.time()) != "racing" or pending(player, time.time()) or not player["attempts"]:
            raise HTTPException(409, "You can lock in after scoring an attempt.")
        player["locked"] = True
        event(room, "locked", player)
        return player, True
    room, revision, player = mutate(code, edit)
    return view(room, revision, player)


@router.post("/{code}/prompts")
def submit(code: str, payload: RacePrompt, request: Request, token: RaceToken = None):
    provider = os.getenv("GROQ_API_KEY")
    def reserve(room):
        player = participant(room, token)
        now = time.time()
        if any(a["id"] == payload.request_id for a in player["attempts"]):
            return (player, False), False
        if phase(room, now) != "racing" or player["locked"] or len(player["attempts"]) >= ATTEMPTS:
            raise HTTPException(409, "Submissions are closed for this racer.")
        if pending(player, now):
            raise HTTPException(409, "Your previous prompt is being judged.")
        if not provider:
            raise HTTPException(503, "Live race generation is unavailable. Try again later.")
        player["pending"] = {"id": payload.request_id, "submitted": now, "expires": now + 100}
        event(room, "launched", player)
        return (player, True), True
    room, revision, (player, reserved) = mutate(code, reserve)
    if not reserved:
        return view(room, revision, player)

    def settle(result):
        def edit(current):
            racer = participant(current, token)
            entry = racer["pending"]
            if not entry or entry["id"] != payload.request_id:
                return racer, False
            racer["pending"] = None
            if result is None or entry["expires"] <= time.time():
                event(current, "retry", racer)
            else:
                racer["attempts"].append({**result, "id": payload.request_id, "submitted": entry["submitted"]})
                racer["locked"] = len(racer["attempts"]) >= ATTEMPTS
                event(current, "scored", racer, result["score"])
            return racer, True
        latest_room, latest_revision, latest_player = mutate(code, edit)
        return view(latest_room, latest_revision, latest_player)

    messages = [{"role": "system", "content": intelligence.SYSTEM + "\nLanguage: Python. Stage: build. "
                 "You are in a prompt race. Implement only the requirements contained in the player's prompt. "
                 "The entry point is solve(capacity, events). Return a complete solution and concise explanation."},
                {"role": "user", "content": payload.prompt}]
    try:
        accounts.limit(request, "race-prompts", 36, 600)
        explanation, code_output, usage = intelligence.generate(messages, provider, 900)
        cases = runner.evaluate(code_output, runner.initial_adapter("python"), CASES, "python") if code_output else []
    except intelligence.AIError as error:
        settle(None)
        raise HTTPException(error.status, str(error), headers=error.headers) from error
    except runner.RunnerError as error:
        settle(None)
        raise HTTPException(503, "The test runner is busy. Your attempt was returned.") from error
    except Exception:
        settle(None)
        raise
    passed = sum(row["passed"] for row in cases)
    rubric = score_prompt(payload.prompt)
    quality = sum(item["points"] for item in rubric)
    test_points = round(40 * passed / len(CASES))
    return settle({"score": quality + test_points, "quality": quality, "test_points": test_points, "passed": passed, "prompt": payload.prompt,
                   "rubric": rubric, "message": explanation, "code": code_output, "tokens": usage["input"] + usage["output"],
                   "checks": [{"name": row["name"], "passed": row["passed"], "expected": row["expected"],
                               "actual": row["actual"], "error": row["error"]} for row in cases if not row.get("hidden")]})

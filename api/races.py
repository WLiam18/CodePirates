"""Durable, server-timed multiplayer rounds for Prompt Circuit."""
import asyncio
import json
import secrets
import time
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from . import accounts, store
from .circuit_questions import QUESTIONS, TUTORIAL

router = APIRouter(prefix="/v1/races")
RaceToken = Annotated[str | None, Header(alias="X-Race-Token")]
Car = Literal["formula", "wedge", "rally"]
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
ROOM_SECONDS = 7200
RULESET = 2
TIMING = {"first": 5, "interval": 20, "window": 17, "duration": 119}
LAST_CLOSE = TIMING["first"] + (len(QUESTIONS) - 1) * TIMING["interval"] + TIMING["window"]


class RacerName(BaseModel):
    name: str = Field(max_length=24)
    car: Car

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value):
        name = " ".join(value.split())
        if not 2 <= len(name) <= 24:
            raise ValueError("Enter a driver name with 2 to 24 characters.")
        return name


class CarChoice(BaseModel):
    car: Car


class Answer(BaseModel):
    gate: int = Field(ge=0, lt=len(QUESTIONS))
    choice: int = Field(ge=0, le=2)


def seat(payload):
    token = secrets.token_urlsafe(32)
    return {"id": uuid.uuid4().hex, "name": payload.name, "car": payload.car,
            "token": accounts.digest(token), "answers": {}}, token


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
    if room.get("ruleset") != RULESET:
        raise HTTPException(410, "This room was created on an earlier circuit. Create a new room to race.")
    if time.time() >= room["created"] + ROOM_SECONDS:
        raise HTTPException(410, "This race room has expired.")
    return room, row[1]


def mutate(code, edit):
    for _ in range(12):
        room, revision = load_room(code)
        player, changed = edit(room)
        if not changed:
            return room, revision, player
        with store.db() as conn:
            written = conn.execute(store.sql("""
                UPDATE race_rooms SET data = ?, revision = revision + 1 WHERE code = ? AND revision = ?
            """), (json.dumps(room), room["code"], revision)).rowcount
        if written:
            return room, revision + 1, player
    raise HTTPException(409, "The room changed. Try again.")


def gate_opens(index):
    return TIMING["first"] + index * TIMING["interval"]


def gate_closes(index):
    return gate_opens(index) + TIMING["window"]


def active_gate(elapsed):
    return next((index for index in range(len(QUESTIONS))
                 if gate_opens(index) <= elapsed < gate_closes(index)), None)


def options(room, gate):
    return [QUESTIONS[gate]["choices"][index] for index in room["orders"][gate]]


def award(room, player, gate):
    choice = player["answers"].get(str(gate))
    return options(room, gate)[choice]["points"] if choice is not None else 0


def receipt(room, player, gate):
    question = QUESTIONS[gate]
    choices = options(room, gate)
    best = max(choices, key=lambda choice: choice["points"])
    chosen = player["answers"].get(str(gate))
    choice = choices[chosen] if chosen is not None else None
    return {"index": gate, "skill": question["skill"], "points": choice["points"] if choice else 0,
            "best": best["text"], "selected": choice["text"] if choice else None,
            "feedback": choice["feedback"] if choice else "This gate closed before you chose a prompt.",
            "best_feedback": best["feedback"]}


def view(room, revision, player, now=None):
    now = time.time() if now is None else now
    elapsed = now - room["starts"] if room["starts"] is not None else None
    state = ("lobby" if elapsed is None else "countdown" if elapsed < 0 else
             "results" if elapsed >= TIMING["duration"] else "racing")
    gate_index = active_gate(elapsed) if elapsed is not None else None
    closed = [i for i in range(len(QUESTIONS)) if elapsed is not None and elapsed >= gate_closes(i)]
    gate = None
    if gate_index is not None:
        question = QUESTIONS[gate_index]
        gate = {"index": gate_index, "skill": question["skill"], "task": question["task"],
                "closes": room["starts"] + gate_closes(gate_index),
                "choices": [choice["text"] for choice in options(room, gate_index)]}
    players = []
    for lane, racer in enumerate(room["players"]):
        awards = [award(room, racer, index) for index in closed]
        players.append({"id": racer["id"], "name": racer["name"], "car": racer["car"], "lane": lane,
                        "score": sum(awards), "boosts": awards,
                        "answered": gate_index is not None and str(gate_index) in racer["answers"]})
    winners = []
    if state == "results":
        best = max(driver["score"] for driver in players)
        winners = [driver["id"] for driver in players if driver["score"] == best]
    return {"code": room["code"], "sequence": revision, "state": state, "now": now,
            "starts": room["starts"], "host": room["host"], "players": players, "timing": TIMING,
            "gate_count": len(QUESTIONS), "last_close": LAST_CLOSE, "gate": gate, "winners": winners,
            "you": {"id": player["id"],
                    "locked_choice": player["answers"].get(str(gate_index)) if gate_index is not None else None,
                    "receipts": [receipt(room, player, index) for index in closed]}}


@router.get("/tutorial")
def tutorial():
    return TUTORIAL


@router.post("", status_code=201)
def create(payload: RacerName, request: Request):
    accounts.limit(request, "race-create", 8, 600)
    player, token = seat(payload)
    randomizer = secrets.SystemRandom()
    for _ in range(8):
        code = "".join(secrets.choice(ALPHABET) for _ in range(6))
        room = {"code": code, "ruleset": RULESET, "created": time.time(), "starts": None, "host": player["id"],
                "orders": [randomizer.sample(range(len(q["choices"])), len(q["choices"])) for q in QUESTIONS],
                "players": [player]}
        with store.db() as conn:
            written = conn.execute(store.sql("INSERT INTO race_rooms (code, data) VALUES (?, ?) ON CONFLICT (code) DO NOTHING"),
                                   (code, json.dumps(room))).rowcount
        if written:
            return {"token": token, "room": view(room, 0, player)}
    raise HTTPException(503, "Could not create a room. Try again.")


@router.post("/{code}/join")
def join(code: str, payload: RacerName, request: Request):
    accounts.limit(request, "race-join", 24, 300)
    credentials = {}
    def edit(room):
        if room["starts"] is not None:
            raise HTTPException(409, "This race has already started.")
        players = room["players"]
        if len(players) >= 2:
            raise HTTPException(409, "Both seats in this room are taken.")
        if any(p["name"].casefold() == payload.name.casefold() for p in players):
            raise HTTPException(409, "Choose a different driver name.")
        player, token = seat(payload)
        credentials["token"] = token
        players.append(player)
        return player, True
    room, revision, player = mutate(code, edit)
    return {"token": credentials["token"], "room": view(room, revision, player)}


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
        last_send = 0.0
        while time.monotonic() < stop and not await request.is_disconnected():
            current = (payload["sequence"], payload["state"],
                       payload["gate"]["index"] if payload["gate"] else None,
                       len(payload["you"]["receipts"]))
            if current != signature or time.monotonic() - last_send >= 6:
                yield "data: " + json.dumps(payload, separators=(",", ":")) + "\n\n"
                signature = current
                last_send = time.monotonic()
            if payload["state"] == "results":
                return
            await asyncio.sleep(0.45)
            try:
                payload = await asyncio.to_thread(snapshot, code, token)
            except HTTPException:
                return
    return StreamingResponse(frames(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"})


@router.post("/{code}/car")
def choose_car(code: str, payload: CarChoice, token: RaceToken = None):
    def edit(room):
        player = participant(room, token)
        if room["starts"] is not None:
            raise HTTPException(409, "Cars are locked once the race starts.")
        if player["car"] == payload.car:
            return player, False
        player["car"] = payload.car
        return player, True
    room, revision, player = mutate(code, edit)
    return view(room, revision, player)


@router.post("/{code}/start")
def start(code: str, token: RaceToken = None):
    def edit(room):
        player = participant(room, token)
        if player["id"] != room["host"]:
            raise HTTPException(403, "Only the host can start the race.")
        if room["starts"] is not None:
            return player, False
        if len(room["players"]) != 2:
            raise HTTPException(409, "Both drivers must be on the grid.")
        room["starts"] = time.time() + 4
        return player, True
    room, revision, player = mutate(code, edit)
    return view(room, revision, player)


@router.post("/{code}/answer")
def answer(code: str, payload: Answer, token: RaceToken = None):
    def edit(room):
        player = participant(room, token)
        key = str(payload.gate)
        if key in player["answers"]:
            if player["answers"][key] == payload.choice:
                return player, False
            raise HTTPException(409, "Your choice is already locked.")
        if room["starts"] is None or active_gate(time.time() - room["starts"]) != payload.gate:
            raise HTTPException(409, "That gate is closed. Choose a prompt at the next gate.")
        player["answers"][key] = payload.choice
        return player, True
    room, revision, player = mutate(code, edit)
    return view(room, revision, player)

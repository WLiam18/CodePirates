"""Server-side attempt policy for browser proctoring signals."""
import base64
import binascii
import hashlib
import hmac
import os
import secrets
import time
from typing import Literal

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

RETURN_LIMIT = 2
FLAG_LIMIT = 5
PASS_SECONDS = 40
IMAGE_RETENTION_DAYS = 30
ACTIVE_STAGES = ("build", "debug")
LABELS = {
    "tab_hidden": "Switched tabs or hid the assessment page",
    "window_left": "Left the full-screen assessment",
    "camera_lost": "Camera stopped providing video",
    "text_insert": "Blocked a paste, drop, or automated text insertion",
    "clipboard": "Blocked an attempt to copy or cut assessment content",
    "typing_burst": "Unusually fast typing reported",
    "lighting": "Camera image remained too dark or backlit",
    "background": "Sustained movement behind the candidate",
    "devtools_shortcut": "Developer Tools shortcut attempted",
    "face_missing": "Face out of the camera frame",
    "multiple_faces": "More than one face in the camera frame",
    "head_turned": "Sustained head turn away from the camera",
    "phone_visible": "Possible phone visible in the camera frame",
    "material_visible": "Possible book or printed text visible in the camera frame",
}
WINDOW_EXITS = {"tab_hidden", "window_left"}
PAUSE = WINDOW_EXITS | {"camera_lost"}
COUNTED = PAUSE | {"text_insert"}


class BrowserCheck(BaseModel):
    client: str = Field(pattern=r"^[a-f0-9-]{36}$")
    consent: bool = False
    camera: bool
    fullscreen: bool
    visible: bool
    lighting_ok: bool


class Incident(BaseModel):
    id: str = Field(pattern=r"^[a-f0-9-]{36}$")
    kind: Literal[
        "tab_hidden", "window_left", "camera_lost", "text_insert", "clipboard", "typing_burst", "lighting", "background",
        "devtools_shortcut", "face_missing", "multiple_faces", "head_turned", "phone_visible", "material_visible",
    ]
    image: str | None = Field(default=None, max_length=144000)
    characters: int | None = Field(default=None, ge=1, le=5000)
    milliseconds: int | None = Field(default=None, ge=1, le=60000)


def enabled():
    return os.getenv("PROOFLOOP_PROCTORING", "1") != "0"


def initial():
    return {"state": "setup", "exits": 0, "flags": 0}


def status(record):
    state = record.get("proctor")
    if not state:
        return None
    return {"state": state["state"], "exits": state["exits"], "flags": state["flags"],
            "return_limit": RETURN_LIMIT, "flag_limit": FLAG_LIMIT,
            "reason": state.get("reason"), "retention_days": IMAGE_RETENTION_DAYS,
            "last_incident": state.get("last_incident")}


def begin(record, client, now):
    record["started"] = now
    record["deadline"] = min(now + record["challenge"]["minutes"] * 60,
                             record["proctor"].get("window_closes", float("inf")))
    record["stage"] = "build"
    record["proctor"]["consented_at"] = now
    record["events"].append({"type": "Camera consent and assessment started", "at": now})
    resume(record, client)


def resume(record, client):
    record["proctor"].update(state="active", client=client, secret=secrets.token_hex(32), reason=None)


def issue(record):
    expiry = str(int(time.time()) + PASS_SECONDS)
    return expiry + "." + signature(record["proctor"]["secret"], expiry)


def signature(secret, expiry):
    return hmac.new(secret.encode(), expiry.encode(), hashlib.sha256).hexdigest()


def valid_pass(record, request, *, allow_expired=False):
    secret = record["proctor"].get("secret")
    token = request.headers.get("X-ProofLoop-Proctor", "")
    expiry, _, signed = token.partition(".")
    if not secret or len(signed) != 64 or not expiry.isascii() or not expiry.isdecimal() or len(expiry) > 12:
        return False
    return ((allow_expired or int(expiry) >= time.time()) and
            hmac.compare_digest(signature(secret, expiry).encode(), signed.encode()))


def require_pass(record, request):
    state = record.get("proctor")
    if state and (state["state"] != "active" or not valid_pass(record, request)):
        raise HTTPException(423, "Complete the camera and full-screen check to continue.")


def image_data(snapshot):
    if not snapshot:
        return None
    try:
        decoded = base64.b64decode(snapshot, validate=True)
    except (ValueError, binascii.Error):
        return None
    return snapshot if decoded.startswith(b"\xff\xd8\xff") and decoded.endswith(b"\xff\xd9") else None


def register(record, incident, now):
    state = record["proctor"]
    events = record["events"]
    if state["state"] != "active" or any(row.get("incident_id") == incident.id for row in events):
        return False
    if incident.kind not in PAUSE and any(row.get("incident_kind") == incident.kind and
                                          row["at"] > now - (5 if incident.kind in COUNTED else 90)
                                          for row in events):
        return False
    counted = incident.kind in COUNTED
    evidence = image_data(incident.image)
    details = {"incident_id": incident.id, "incident_kind": incident.kind, "counted": counted,
               "has_image": bool(evidence), "client_reported": True, "at": now,
               "type": LABELS[incident.kind], "revision_id": record["revisions"][-1]["id"]}
    if incident.kind == "typing_burst" and incident.characters and incident.milliseconds:
        details.update(characters=incident.characters, milliseconds=incident.milliseconds)
    events.append(details)
    state["last_incident"] = {"id": incident.id, "kind": incident.kind, "label": details["type"], "counted": counted}
    state["flags"] += int(counted)
    state["exits"] += int(incident.kind in WINDOW_EXITS)
    if state["exits"] > RETURN_LIMIT or state["flags"] >= FLAG_LIMIT:
        reason = (f"{details['type']} after using both returns."
                  if state["exits"] > RETURN_LIMIT else "The candidate reached the integrity flag limit.")
        state.update(state="disqualified", reason=reason)
        record.update(stage="disqualified", ended_at=now, completion_reason="integrity_limit", operation=None)
        events.append({"type": "Assessment disqualified", "reason": reason, "at": now})
    elif incident.kind in PAUSE:
        state.update(state="paused", reason=LABELS[incident.kind])
    return (incident.id, evidence, now + IMAGE_RETENTION_DAYS * 86400) if evidence else True

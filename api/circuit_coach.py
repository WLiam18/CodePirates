"""Optional coaching grounded in a driver's finished race."""
import json
import logging
import time

from fastapi import APIRouter, Depends, HTTPException, Request

from . import accounts, intelligence, races


router = APIRouter(prefix="/v1/circuit-coach")
logger = logging.getLogger(__name__)


def practice_focus(receipts):
    # Prioritize mistakes on prompts the player tried. A missed gate may be a timing issue.
    attempted = [row for row in receipts if row["selected"] is not None and row["points"] < 20]
    missed = [row for row in receipts if row["selected"] is None]
    targets = sorted(attempted, key=lambda row: row["points"]) or missed or receipts
    target = targets[0]
    source = "guide"
    if len(attempted) >= 2:
        choices = {
            str(row["index"]): f'{row["skill"]}. Practice: {row["best_feedback"]}'
            for row in targets[:2]
        }
        evidence = [{
            "skill": row["skill"], "points": row["points"],
            "task": row["task"], "selected_prompt": row["selected"],
            "feedback": row["feedback"],
        } for row in targets[:2]]
        try:
            answer = intelligence.laya_predict(json.dumps(evidence), {
                "focus": {"type": "choice",
                          "instructions": "Select the single most transferable prompt habit for this learner "
                                          "to practice next, based on the recorded mistakes.",
                          "criteria": choices},
            }, wait=0, timeout=22).get("focus", {})
            option = answer.get("choice")
            confidence = (answer.get("probabilities") or {}).get(option, 0)
            if (option in choices and confidence >= 0.55 and
                    not (answer.get("abstain") or answer.get("unbound") or answer.get("route") == "review")):
                target = next(row for row in targets[:2] if str(row["index"]) == option)
                source = "laya"
        except Exception as error:
            logger.info("Circuit coaching used the guide (%s)", type(error).__name__)
    return {"gate": target["index"], "skill": target["skill"], "tip": target["best_feedback"], "source": source}


@router.post("")
def coach(seat: races.SavedSeat, request: Request, _candidate=Depends(accounts.require_candidate)):
    verified = next(races.verified_history([seat]), None)
    if not verified:
        raise HTTPException(404, "Race result could not be found.")
    room, player = verified
    if room["starts"] + races.finish_at(room, races.schedule_for(room)) > time.time():
        raise HTTPException(409, "Coaching becomes available after the race.")
    accounts.limit(request, "circuit-coach", 6)
    return practice_focus([races.receipt(room, player, index) for index in range(races.GATES)])

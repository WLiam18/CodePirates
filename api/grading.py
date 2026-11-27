import io
import re

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

from .intelligence import laya_scores

def fraction(results):
    total = sum(case["weight"] for case in results)
    passed = sum(case["weight"] for case in results if case["passed"])
    return passed / total if total else 0

def evidence_for(key, turns):
    if key in ("evidence", "focus"):
        return next((turn for turn in reversed(turns[1:]) if turn.get("evidence")), turns[-1] if len(turns) > 1 else {})
    return turns[0] if turns else {}

def rule_levels(turns):
    initial = turns[0]["prompt"] if turns else ""
    match = lambda pattern: bool(re.search(pattern, initial, re.I))
    followups = turns[1:]
    observed = any(turn.get("evidence") or re.search(r"fail(ed|ing)?|coverage|edge case|expected", turn["prompt"], re.I) for turn in followups)
    focused = any(re.search(r"keep|preserve|only|unchanged|smallest|still", turn["prompt"], re.I) for turn in followups)
    return dict(contract=int(match(r"\bsolve\b|\bfunction\b")) + int(match(r"return|output")),
                constraints=int(match(r"must|only|use|avoid")) + int(match(r"\bPython\b|\blibrary\b|\bcomplexity\b|\binteger\b")),
                examples=int(match(r"example|edge|zero|empty|boundary")) + int(match(r"expected|returns? [0-9]|None|null")),
                verification=int(match(r"test|verify|assert")) + int(match(r"test .*\b(0|empty|overdue|boundary|exhausted)\b|assert")),
                evidence=2 if any(turn.get("evidence") for turn in followups) else int(observed),
                focus=2 if focused else int(bool(followups)))

def rubric_score(record, use_laya=True):
    turns = record["turns"]
    model, status = laya_scores(record["challenge"], turns) if use_laya else ({}, "synthetic-reference")
    levels = rule_levels(turns)
    rows = []
    for row in record["challenge"]["rubric"]:
        key = row["id"]
        decision = model.get(key)
        turn = evidence_for(key, turns)
        usable = bool(turn and decision and not decision["review"])
        level = decision["level"] if usable else (levels[key] if turn else 0)
        maximum = 5 if key in ("evidence", "focus") else 10
        rows.append({"id": key, "label": row["label"], "points": level * maximum / 2, "maximum": maximum,
                     "reason": row["anchors"][level], "evidence": (turn.get("prompt") or "")[:500],
                     "turn_id": turn.get("id"), "source": "Laya" if usable else ("Rule-based" if turn else "No evidence"),
                     "review": bool(turn and (not usable)), "confidence": decision["confidence"] if decision else None})
    return rows, status

def score(record):
    rubric = record.get("graded_rubric") or []
    quality = sum(row["points"] for row in rubric if row["id"] not in ("evidence", "focus"))
    improvement = sum(row["points"] for row in rubric if row["id"] in ("evidence", "focus"))
    build = round(30 * fraction(record.get("build_results") or []), 2)
    debug = round(20 * fraction(record.get("debug_results") or []), 2)
    return {"quality": quality, "improvement": improvement, "build": build, "debug": debug,
            "total": round(quality + improvement + build + debug, 2), "rubric": rubric,
            "laya": record.get("laya_status", "pending")}

def tokens(record):
    return sum(turn["usage"]["input"] + turn["usage"]["output"] for turn in record["turns"])

def export(records):
    workbook = Workbook()
    scores = workbook.active
    scores.title = "Scorecards"
    scores.append(["Candidate", "Challenge", "Stage", "Prompt quality /40", "Improvement /10", "Build /30", "Debug /20", "Total /100", "Tokens used", "Budget", "Synthetic", "Laya"])
    usage = workbook.create_sheet("Token analytics")
    usage.append(["Candidate", "Request", "Model", "Input", "Output", "Cached input", "Full history estimate", "Compact estimate", "Estimated saved", "Source"])
    evidence = workbook.create_sheet("Rubric evidence")
    evidence.append(["Candidate", "Criterion", "Points", "Maximum", "Reason", "Prompt excerpt", "Source", "Review needed", "Confidence", "Original points", "Original evaluator"])
    for record in records:
        result = score(record)
        scores.append([record["candidate"], record["challenge"]["title"], record["stage"], *[result[k] for k in ("quality", "improvement", "build", "debug", "total")],
                       tokens(record), record["challenge"]["budget"], record["synthetic"], result["laya"]])
        for turn in record["turns"]:
            totals, context = turn["usage"], turn["context"]
            usage.append([record["candidate"], turn["id"], turn["model"], totals["input"], totals["output"], totals["cached"],
                          context["full"], context["compact"], context["saved"], "Synthetic" if record["synthetic"] else "Provider"])
        for row in result["rubric"]:
            evidence.append([record["candidate"], row["label"], row["points"], row["maximum"], row["reason"], row["evidence"],
                             row["source"], row["review"], row["confidence"], (row.get("original") or {}).get("points"), (row.get("original") or {}).get("source")])
    for sheet in workbook:
        sheet.freeze_panes = "C2"
        sheet.auto_filter.ref = sheet.dimensions
        for column in sheet.columns:
            width = max(len(str(cell.value or "")) for cell in column)
            sheet.column_dimensions[get_column_letter(column[0].column)].width = min(max(width + 3, 14), 65)
            for cell in column:
                if cell.row == 1:
                    cell.fill = PatternFill("solid", fgColor="183830")
                    cell.font = Font(bold=True, color="FFFFFF")
                elif isinstance(cell.value, str):
                    cell.data_type = "s"
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()

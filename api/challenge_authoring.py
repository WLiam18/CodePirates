"""Validation shared by workspace and platform assessment publishing."""
from typing import Annotated, Any, Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator

from . import runner
from .catalog import COMMON_RUBRIC


class Case(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=100)
    args: list[Any] = Field(max_length=20)
    expected: Any
    hidden: bool = False
    debug: bool = True
    weight: int = Field(default=1, ge=1, le=20)

class Criterion(BaseModel):
    id: str
    label: str = Field(min_length=1, max_length=80)
    anchors: list[Annotated[str, Field(min_length=1, max_length=250)]] = Field(min_length=3, max_length=3)

class Challenge(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=55)
    title: str = Field(min_length=1, max_length=90)
    description: str = Field(min_length=10, max_length=5000)
    language: Literal["python", "javascript"] = "python"
    minutes: int = Field(ge=1, le=180)
    budget: int = Field(ge=500, le=100000)
    starter: str = Field(min_length=1, max_length=16000)
    reference: str = Field(min_length=1, max_length=16000)
    regression: str = Field(min_length=1, max_length=1000)
    rubric: list[Criterion] = Field(min_length=6, max_length=6)
    cases: list[Case] = Field(min_length=2, max_length=20)
    published: bool = False

    @model_validator(mode="after")
    def validate_setup(self):
        if [row.id for row in self.rubric] != [row["id"] for row in COMMON_RUBRIC]:
            raise ValueError("Rubric criterion IDs and order must match the six scoring categories")
        if len({case.id for case in self.cases}) != len(self.cases):
            raise ValueError("Case IDs must be unique")
        if all(case.hidden for case in self.cases) or not any(case.hidden for case in self.cases):
            raise ValueError("Add at least one public and one hidden test")
        if not any(case.debug and not case.hidden for case in self.cases):
            raise ValueError("Add at least one public debugging case")
        return self


def prepare_challenge(slug, payload, previous):
    if slug != payload.id:
        raise HTTPException(422, "Challenge ID does not match this route")
    record = payload.model_dump()
    record["version"] = previous["version"] + 1 if previous else 1
    if record["published"] and (not previous or any(record[field] != previous[field] for field in ("reference", "regression", "language", "cases", "published"))):
        try:
            baseline = runner.evaluate(record["reference"], runner.initial_adapter(record["language"]), record["cases"], record["language"])
            debug = runner.evaluate(record["reference"], runner.mutated_adapter(record), [row for row in record["cases"] if row["debug"]], record["language"])
        except runner.RunnerError as error:
            raise HTTPException(503, str(error)) from error
        if not all(row["passed"] for row in baseline):
            raise HTTPException(422, "Reference solution must pass every build test.")
        if not any(not row["passed"] and not row["hidden"] and not row["error"] for row in debug):
            raise HTTPException(422, "The mutation must produce a wrong result on a public debug test.")
    return record

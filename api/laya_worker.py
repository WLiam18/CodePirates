"""Run Laya outside the assessment API's process."""
import json
import os
import sys
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch


def model_reference():
    return os.getenv("LAYA_MODEL", "convaiinnovations/laya")


def main():
    try:
        # On the hosted Linux runner, let the OS reclaim the grader before the API.
        Path("/proc/self/oom_score_adj").write_text("750")
    except OSError:
        pass
    state, questions = json.load(sys.stdin)
    with redirect_stdout(sys.stderr):
        import laya
        import torch
        from laya.common import DecisionModel

        torch.set_num_threads(1)
        load_state_dict = DecisionModel.load_state_dict

        def load_checkpoint(model, weights, *, strict=True):
            # Keep the checkpoint's storage and precision. Laya's default loader
            # copies the half-precision tensors into a second, float32 model.
            return load_state_dict(model, weights, strict=strict, assign=True)

        # Scope this compatibility adapter to Laya 0.5.1's loader in this worker.
        with patch.object(DecisionModel, "load_state_dict", load_checkpoint):
            agent = laya.Agent(model_reference(), device="cpu", vegaml=False)
        answers = agent.predict(state, questions)["answers"]
    json.dump(answers, sys.stdout)


if __name__ == "__main__":
    main()

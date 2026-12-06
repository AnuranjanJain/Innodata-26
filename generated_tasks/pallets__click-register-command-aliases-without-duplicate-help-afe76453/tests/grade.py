"""Run the task verifier and write Harbor's reward and grading evidence."""
import json
import os
import subprocess
from pathlib import Path

from parser import parse

TASK = Path(__file__).resolve().parent
LOGS = Path(os.environ.get("FOUNDRY_VERIFIER_LOGS", "/logs/verifier"))
APP = Path(os.environ.get("FOUNDRY_VERIFIER_APP", "/app"))


def load(name):
    return json.loads((TASK / name).read_text())


def main():
    LOGS.mkdir(parents=True, exist_ok=True)
    feature = load("fail_to_pass.json")
    regression = load("pass_to_pass.json")
    all_tests = load("feature_tests.json")
    paths = sorted({node.split("::", 1)[0] for node in [*all_tests, *regression]})
    details = dict(f2p_passed=0, f2p_total=len(feature), p2p_passed=0,
                   p2p_total=len(regression), resolved=False)
    reward = 0.0
    try:
        # The generated patch only adds this file. Replace any solver-supplied version.
        (APP / "tests/test_task_foundry.py").unlink(missing_ok=True)
        subprocess.run(["git", "apply", str(TASK / "test_patch.diff")], cwd=APP, check=True)
        result = subprocess.run(["sh", str(TASK / "run_script.sh"), *paths], cwd=APP)
        if result.returncode not in {0, 1}:
            raise RuntimeError(f"Test suite exited with code {result.returncode}")
        statuses = parse(LOGS / "tests.json")
        details["f2p_passed"] = sum(statuses.get(node) == "PASSED" for node in feature)
        details["p2p_passed"] = sum(statuses.get(node) == "PASSED" for node in regression)
        compatibility = set(all_tests).difference(feature)
        if details["p2p_passed"] == len(regression) and all(statuses.get(node) == "PASSED" for node in compatibility):
            reward = details["f2p_passed"] / len(feature)
        details["resolved"] = reward == 1.0
    except Exception as error:
        details["error"] = str(error)
    (LOGS / "grading_details.json").write_text(json.dumps(details, indent=2) + "\n")
    (LOGS / "reward.json").write_text(json.dumps({"reward": reward}) + "\n")


if __name__ == "__main__":
    main()

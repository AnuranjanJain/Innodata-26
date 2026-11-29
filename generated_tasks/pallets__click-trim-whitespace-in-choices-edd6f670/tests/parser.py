"""Translate the captured pytest report into grader test outcomes."""
import json


def parse(path):
    payload = json.loads(path.read_text())
    if payload["setup"]:
        raise RuntimeError(payload["setup"][0])
    statuses = {"pass": "PASSED", "fail": "FAILED", "error": "ERROR", "skip": "SKIPPED"}
    return {test["id"]: statuses[test["status"]] for test in payload["tests"]}

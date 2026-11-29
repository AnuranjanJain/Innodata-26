"""Capture pytest node IDs and assertion evidence without parsing terminal output."""
import json
import os
import sys
from pathlib import Path

import pytest


class Report:
    def __init__(self):
        self.tests = {}
        self.setup = []

    def pytest_collectreport(self, report):
        if report.failed or report.skipped:
            self.setup.append(str(report.longrepr))

    def pytest_runtest_logreport(self, report):
        if report.when != "call" and report.passed:
            return
        row = {"id": report.nodeid}
        if report.skipped:
            row["status"] = "skip"
        elif report.when != "call":
            row["status"] = "error"
            self.setup.append(str(report.longrepr))
        elif report.failed:
            crash = getattr(report.longrepr, "reprcrash", None)
            message = crash.message if crash else str(report.longrepr)
            prefix = "AssertionError: FOUNDRY "
            row.update(status="fail", message=message)
            if message.startswith(prefix):
                try:
                    row.update(json.loads(message[len(prefix):]))
                except ValueError:
                    pass
        else:
            row["status"] = "pass"
        if self.tests.get(report.nodeid, {}).get("status") != "error":
            self.tests[report.nodeid] = row


if __name__ == "__main__":
    destination = Path(sys.argv[1])
    report = Report()
    os.environ["PYTEST_DISABLE_PLUGIN_AUTOLOAD"] = "1"
    status = pytest.main(["-q", "--tb=short", *sys.argv[2:]], plugins=[report])
    destination.write_text(json.dumps({"tests": list(report.tests.values()), "setup": report.setup}))
    sys.exit(status)

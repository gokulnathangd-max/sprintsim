#!/usr/bin/env python3
"""
DAY 03 — Bug Triage, Log Parser & Pull Request Readiness Gate
Evaluates sequential sub-labs 3.1 -> 3.4 in the student's workspace directory.
"""

import importlib.util
import json
import os
import subprocess
import sys

WORKSPACE_DIR = os.environ.get("LAB_WORKSPACE_DIR") or os.getcwd()
results = []


def check(condition, message, hint=""):
    results.append((bool(condition), message, hint))
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {message}")
    if not condition and hint:
        print(f"  HINT: {hint}")


def main():
    print("=== DAY 03 LOG PARSER & TRIAGE (3.1 -> 3.4) — Auto-Check Gate ===\n")

    # 3.1 — Seeded Log & Environment
    log_path = os.path.join(WORKSPACE_DIR, "logs", "app.log")
    check(os.path.isfile(log_path), "3.1 Seeded log file logs/app.log exists.", "Ensure logs/app.log is present.")

    venv_bins = [
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python3"),
        os.path.join(WORKSPACE_DIR, "venv", "Scripts", "python.exe"),
    ]
    check(any(os.path.isfile(p) for p in venv_bins), "3.1 Virtual environment binary exists in venv/.", "Run: python3 -m venv venv")

    req_path = os.path.join(WORKSPACE_DIR, "requirements.txt")
    req_ok = os.path.isfile(req_path) and "pytest" in open(req_path, encoding="utf-8").read().lower()
    check(req_ok, "3.1 requirements.txt exists and declares pytest.", 'Create requirements.txt with "pytest".')

    # 3.2 — Log Parser Implementation
    parser_path = os.path.join(WORKSPACE_DIR, "app", "log_parser.py")
    parser_ok = False
    if os.path.isfile(parser_path):
        try:
            spec = importlib.util.spec_from_file_location("day03_parser", parser_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            fn = getattr(mod, "parse_incident_log", None)
            if callable(fn):
                sample = open(log_path, encoding="utf-8").read() if os.path.isfile(log_path) else ""
                parsed = fn(sample)
                empty_res = fn("")
                malformed_res = fn("BAD LINE\n\n")
                parser_ok = (
                    isinstance(parsed, dict)
                    and parsed.get("totals", {}).get("ERROR") == 3
                    and parsed.get("totals", {}).get("WARN") == 2
                    and parsed.get("by_service", {}).get("billing-api", {}).get("ERROR") == 2
                    and empty_res.get("totals", {}).get("ERROR") == 0
                    and malformed_res.get("totals", {}).get("ERROR") == 0
                )
        except Exception as exc:
            check(False, f"3.2 app/log_parser.py failed to load: {exc}", "Fix syntax/import errors in app/log_parser.py.")
    check(
        parser_ok,
        "3.2 app/log_parser.py parses ERROR/WARN counts by service and handles empty/malformed lines.",
        "Implement parse_incident_log(log_text: str) -> dict in app/log_parser.py.",
    )

    # 3.3 — Exported JSON Report
    report_path = os.path.join(WORKSPACE_DIR, "output", "incident_summary.json")
    report_ok = False
    if os.path.isfile(report_path):
        try:
            data = json.load(open(report_path, encoding="utf-8"))
            report_ok = (
                isinstance(data, dict)
                and data.get("totals", {}).get("ERROR") == 3
                and data.get("totals", {}).get("WARN") == 2
                and data.get("by_service", {}).get("billing-api", {}).get("ERROR") == 2
            )
        except Exception:
            report_ok = False
    check(
        report_ok,
        "3.3 output/incident_summary.json contains valid incident summary JSON.",
        "Export parsed logs/app.log summary to output/incident_summary.json.",
    )

    # 3.4 — Edge-Case Unit Tests
    test_file = os.path.join(WORKSPACE_DIR, "tests", "test_log_parser.py")
    tests_ok = False
    if os.path.isfile(test_file):
        src = open(test_file, encoding="utf-8").read()
        test_count = sum(1 for l in src.splitlines() if l.lstrip().startswith("def test_"))
        if test_count >= 2:
            py_res = subprocess.run(
                [sys.executable, "-m", "pytest", "tests/test_log_parser.py", "-q"],
                cwd=WORKSPACE_DIR,
                capture_output=True,
                text=True,
                env={**os.environ, "PYTHONPATH": WORKSPACE_DIR},
            )
            tests_ok = py_res.returncode == 0
    check(
        tests_ok,
        "3.4 tests/test_log_parser.py has 2+ passing pytest edge-case tests.",
        "Write 2+ test_* functions in tests/test_log_parser.py and pass pytest.",
    )

    passed = sum(1 for ok, _, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()

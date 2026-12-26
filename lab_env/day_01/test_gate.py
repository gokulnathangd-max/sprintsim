#!/usr/bin/env python3
"""
DAY 01 — 0-to-1 Project Creation Auto-Check Gate
Evaluates exercises 1.1 -> 1.4 in the student's workspace directory.
"""

import importlib.util
import os
import subprocess
import sys

WORKSPACE_DIR = os.environ.get("LAB_WORKSPACE_DIR") or os.getcwd()
results = []


def check(condition, message):
    results.append((bool(condition), message))
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {message}")


def main():
    print("=== DAY 01 PROJECT CREATION (1.1 -> 1.4) — Auto-Check Gate ===\n")

    # 1.1 Environment Setup: venv + requirements.txt
    has_venv = os.path.isdir(os.path.join(WORKSPACE_DIR, "venv")) or os.path.isdir(
        os.path.join(WORKSPACE_DIR, ".venv")
    )
    check(has_venv, "1.1 Virtual environment directory exists (venv/ or .venv/).")

    req_path = os.path.join(WORKSPACE_DIR, "requirements.txt")
    req_ok = False
    if os.path.isfile(req_path):
        with open(req_path, "r", encoding="utf-8") as f:
            req_text = f.read().strip().lower()
        req_ok = "pytest" in req_text
    check(req_ok, "1.1 requirements.txt exists and includes pytest.")

    # 1.2 Project Scaffolding: app/ + tests/ files
    expected_files = [
        os.path.join("app", "__init__.py"),
        os.path.join("app", "formatter.py"),
        os.path.join("tests", "__init__.py"),
        os.path.join("tests", "test_formatter.py"),
    ]
    missing = [rel for rel in expected_files if not os.path.isfile(os.path.join(WORKSPACE_DIR, rel))]
    check(
        len(missing) == 0,
        "1.2 Scaffold files present: app/__init__.py, app/formatter.py, tests/__init__.py, tests/test_formatter.py"
        + (f" (missing: {', '.join(missing)})" if missing else ""),
    )

    # 1.3 Git Initialization: .git + at least one commit
    has_git = os.path.isdir(os.path.join(WORKSPACE_DIR, ".git"))
    check(has_git, "1.3 Git repository initialized (.git/ exists).")

    has_commit = False
    if has_git:
        git_res = subprocess.run(
            ["git", "rev-parse", "--verify", "HEAD"],
            cwd=WORKSPACE_DIR,
            capture_output=True,
            text=True,
        )
        has_commit = git_res.returncode == 0
    check(has_commit, "1.3 Initial Git commit exists (HEAD is valid).")

    # 1.4 Core Build & Tests: format_ticket_id + pytest
    formatter_path = os.path.join(WORKSPACE_DIR, "app", "formatter.py")
    func_ok = False
    if os.path.isfile(formatter_path):
        try:
            spec = importlib.util.spec_from_file_location("day01_formatter", formatter_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            fn = getattr(mod, "format_ticket_id", None)
            if callable(fn):
                r1 = fn("ACM", 7) == "ACM-007"
                r2 = fn("civic", 42) == "CIVIC-042"
                r3 = False
                try:
                    fn("", 1)
                except ValueError:
                    r3 = True
                r4 = False
                try:
                    fn("ACM", -1)
                except ValueError:
                    r4 = True
                func_ok = r1 and r2 and r3 and r4
        except Exception as exc:
            check(False, f"1.4 app/formatter.py failed to load: {exc}")
    check(
        func_ok,
        '1.4 format_ticket_id("ACM", 7) == "ACM-007", format_ticket_id("civic", 42) == "CIVIC-042", and ValueError on invalid inputs.',
    )

    pytest_ok = False
    test_file = os.path.join(WORKSPACE_DIR, "tests", "test_formatter.py")
    if os.path.isfile(test_file):
        py_res = subprocess.run(
            [sys.executable, "-m", "pytest", "tests", "-q"],
            cwd=WORKSPACE_DIR,
            capture_output=True,
            text=True,
            env={**os.environ, "PYTHONPATH": WORKSPACE_DIR},
        )
        pytest_ok = py_res.returncode == 0
        if not pytest_ok:
            detail = (py_res.stdout or py_res.stderr or "").strip().splitlines()[-1:]
            check(False, f"1.4 pytest unit tests pass ({detail[0] if detail else 'failed'})")
        else:
            check(True, "1.4 pytest unit tests in tests/ pass.")
    else:
        check(False, "1.4 pytest unit tests in tests/ pass (tests/test_formatter.py missing).")

    passed = sum(1 for ok, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")
    if passed == total:
        print("CLEARED — Day 01 0-to-1 Project Creation complete.")
        sys.exit(0)
    else:
        print("NOT CLEARED — Complete remaining checks and re-run evaluation.")
        sys.exit(1)


if __name__ == "__main__":
    main()

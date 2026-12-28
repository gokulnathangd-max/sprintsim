#!/usr/bin/env python3
"""
DAY 01 — 0-to-1 Python Engineering Project Gate
Evaluates sequential sub-labs 1.1 -> 1.4 in the student's workspace directory.
"""

import importlib.util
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
    print("=== DAY 01 PROJECT CREATION (1.1 -> 1.4) — Auto-Check Gate ===\n")

    # 1.1 — Virtual Environment & Dependency Manifest
    venv_bins = [
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python3"),
        os.path.join(WORKSPACE_DIR, "venv", "Scripts", "python.exe"),
        os.path.join(WORKSPACE_DIR, ".venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, ".venv", "Scripts", "python.exe"),
    ]
    has_venv_bin = any(os.path.isfile(p) for p in venv_bins)
    check(
        has_venv_bin,
        "1.1 Virtual environment binary exists (venv/bin/python or venv/Scripts/python.exe).",
        "Run: python3 -m venv venv",
    )

    req_path = os.path.join(WORKSPACE_DIR, "requirements.txt")
    req_ok = False
    if os.path.isfile(req_path):
        with open(req_path, "r", encoding="utf-8") as f:
            req_text = f.read().lower()
        req_ok = "pytest" in req_text
    check(
        req_ok,
        "1.1 requirements.txt exists and declares pytest.",
        'Create requirements.txt containing "pytest".',
    )

    # 1.2 — Project Scaffolding & Filenames
    required_paths = [
        os.path.join("app", "__init__.py"),
        os.path.join("app", "main.py"),
        os.path.join("tests", "test_main.py"),
        "README.md",
        ".gitignore",
    ]
    missing = [rel for rel in required_paths if not os.path.isfile(os.path.join(WORKSPACE_DIR, rel))]
    check(
        len(missing) == 0,
        "1.2 Scaffold files exist: app/__init__.py, app/main.py, tests/test_main.py, README.md, .gitignore"
        + (f" (missing: {', '.join(missing)})" if missing else ""),
        "Create all required scaffold files and directories.",
    )

    gitignore_ok = False
    gi_path = os.path.join(WORKSPACE_DIR, ".gitignore")
    if os.path.isfile(gi_path):
        with open(gi_path, "r", encoding="utf-8") as f:
            gi_lines = [line.strip() for line in f.read().splitlines() if line.strip() and not line.strip().startswith("#")]
        gitignore_ok = any(line in ("venv", "venv/", "/venv", "/venv/", ".venv", ".venv/") for line in gi_lines)
    check(
        gitignore_ok,
        "1.2 .gitignore ignores venv/.",
        "Add 'venv/' to .gitignore.",
    )

    # 1.3 — Git Initialization & Clean Commit
    has_git = os.path.isdir(os.path.join(WORKSPACE_DIR, ".git"))
    check(
        has_git,
        "1.3 Git repository initialized (.git/ exists).",
        "Run: git init",
    )

    has_commit = False
    venv_untracked = False
    if has_git:
        log_res = subprocess.run(
            ["git", "log", "-n", "1"],
            cwd=WORKSPACE_DIR,
            capture_output=True,
            text=True,
        )
        has_commit = log_res.returncode == 0
        ls_res = subprocess.run(
            ["git", "ls-files", "venv"],
            cwd=WORKSPACE_DIR,
            capture_output=True,
            text=True,
        )
        venv_untracked = ls_res.returncode == 0 and ls_res.stdout.strip() == ""
    check(
        has_commit,
        "1.3 Initial Git commit exists (git log -n 1 succeeds).",
        'Run: git add . && git commit -m "chore: initial scaffold"',
    )
    check(
        venv_untracked,
        "1.3 venv/ is not tracked in Git (git ls-files venv is empty).",
        "Ensure venv/ is in .gitignore and not staged/committed.",
    )

    # 1.4 — Core Implementation & Unit Tests
    main_path = os.path.join(WORKSPACE_DIR, "app", "main.py")
    func_ok = False
    if os.path.isfile(main_path):
        try:
            spec = importlib.util.spec_from_file_location("day01_main", main_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            fn = getattr(mod, "format_ticket_id", None)
            if callable(fn):
                r1 = fn("SPR", 1) == "SPR-001"
                r2 = fn("civic", 42) == "CIVIC-042"
                r3 = fn("  acm ", 1234) == "ACM-1234"
                r4 = False
                try:
                    fn("", 1)
                except ValueError:
                    r4 = True
                r5 = False
                try:
                    fn("SPR", -1)
                except ValueError:
                    r5 = True
                r6 = False
                try:
                    fn("SPR", True)
                except ValueError:
                    r6 = True
                func_ok = r1 and r2 and r3 and r4 and r5 and r6
        except Exception as exc:
            check(False, f"1.4 app/main.py failed to import: {exc}", "Fix syntax or import errors in app/main.py.")
    check(
        func_ok,
        '1.4 format_ticket_id("SPR", 1) == "SPR-001" and raises ValueError on invalid inputs.',
        "Implement format_ticket_id(prefix: str, number: int) -> str in app/main.py.",
    )

    test_file = os.path.join(WORKSPACE_DIR, "tests", "test_main.py")
    pytest_ok = False
    if os.path.isfile(test_file):
        with open(test_file, "r", encoding="utf-8") as f:
            test_src = f.read()
        test_count = sum(1 for line in test_src.splitlines() if line.lstrip().startswith("def test_"))
        if test_count < 2:
            check(
                False,
                f"1.4 tests/test_main.py contains at least 2 unit tests (found {test_count}).",
                "Write at least 2 test_* functions in tests/test_main.py.",
            )
        else:
            py_res = subprocess.run(
                [sys.executable, "-m", "pytest", "tests/test_main.py", "-q"],
                cwd=WORKSPACE_DIR,
                capture_output=True,
                text=True,
                env={**os.environ, "PYTHONPATH": WORKSPACE_DIR},
            )
            pytest_ok = py_res.returncode == 0
            detail = (py_res.stdout or py_res.stderr or "").strip().splitlines()[-1:]
            check(
                pytest_ok,
                "1.4 pytest tests/test_main.py passes (2+ unit tests).",
                detail[0] if not pytest_ok and detail else "Run python3 -m pytest tests/test_main.py to debug.",
            )
    else:
        check(
            False,
            "1.4 pytest tests/test_main.py passes (2+ unit tests).",
            "Create tests/test_main.py with at least 2 unit tests.",
        )

    passed = sum(1 for ok, _, _ in results if ok)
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

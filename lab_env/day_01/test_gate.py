#!/usr/bin/env python3
"""
DAY 01 — 0-to-1 Python Engineering Project Gate
Evaluates sequential sub-labs 1.1 -> 1.3 in the student's workspace directory.
"""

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
    print("=== DAY 01 PROJECT CREATION (1.1 -> 1.3) — Auto-Check Gate ===\n")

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

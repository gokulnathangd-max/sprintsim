#!/usr/bin/env python3
"""
DAY 02 — Git Branching & REST API Schema Validation Gate
Evaluates sequential sub-labs 2.1 -> 2.4 in the student's workspace directory.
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
    print("=== DAY 02 GIT BRANCHING & SCHEMA VALIDATION (2.1 -> 2.4) — Auto-Check Gate ===\n")

    # 2.1 — Environment & Main Branch Setup
    venv_bins = [
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python3"),
        os.path.join(WORKSPACE_DIR, "venv", "Scripts", "python.exe"),
    ]
    check(any(os.path.isfile(p) for p in venv_bins), "2.1 Virtual environment binary exists in venv/.", "Run: python3 -m venv venv")

    req_path = os.path.join(WORKSPACE_DIR, "requirements.txt")
    req_ok = os.path.isfile(req_path) and "pytest" in open(req_path, encoding="utf-8").read().lower()
    check(req_ok, "2.1 requirements.txt exists and declares pytest.", 'Create requirements.txt with "pytest".')

    has_git = os.path.isdir(os.path.join(WORKSPACE_DIR, ".git"))
    has_commit = False
    current_branch = ""
    if has_git:
        has_commit = subprocess.run(["git", "log", "-n", "1"], cwd=WORKSPACE_DIR, capture_output=True).returncode == 0
        br = subprocess.run(["git", "branch", "--show-current"], cwd=WORKSPACE_DIR, capture_output=True, text=True)
        current_branch = br.stdout.strip()
    check(has_git and has_commit, "2.1 Git repository initialized with at least one commit.", 'Run: git init -b main && git add . && git commit -m "chore: init main"')

    # 2.2 — Feature Branch
    check(
        current_branch == "feat/payload-validator",
        f'2.2 Active Git branch is "feat/payload-validator" (got "{current_branch or "none"}").',
        "Run: git checkout -b feat/payload-validator",
    )

    # 2.3 — User Payload Validator
    val_path = os.path.join(WORKSPACE_DIR, "app", "validator.py")
    val_ok = False
    if os.path.isfile(val_path):
        try:
            spec = importlib.util.spec_from_file_location("day02_validator", val_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            fn = getattr(mod, "validate_user_payload", None)
            if callable(fn):
                res = fn({"name": "  Maya Lin ", "email": "Maya@SprintSim.io", "role": "student"})
                r1 = isinstance(res, dict) and res.get("name") == "Maya Lin" and res.get("email") == "maya@sprintsim.io" and res.get("role") == "STUDENT"
                r2 = r3 = r4 = False
                try:
                    fn({"name": "", "email": "a@b.com", "role": "STUDENT"})
                except ValueError:
                    r2 = True
                try:
                    fn({"name": "Aarav", "email": "invalid-email", "role": "STUDENT"})
                except ValueError:
                    r3 = True
                try:
                    fn({"name": "Aarav", "email": "a@b.com", "role": "SUPERUSER"})
                except ValueError:
                    r4 = True
                val_ok = r1 and r2 and r3 and r4
        except Exception as exc:
            check(False, f"2.3 app/validator.py failed to load: {exc}", "Fix syntax/import errors in app/validator.py.")
    check(
        val_ok,
        "2.3 app/validator.py implements validate_user_payload() with field, email, and role checks.",
        "Implement validate_user_payload(payload: dict) -> dict raising ValueError on invalid fields.",
    )

    # 2.4 — Unit Tests & Clean Feature Branch Commit
    test_file = os.path.join(WORKSPACE_DIR, "tests", "test_validator.py")
    tests_ok = False
    if os.path.isfile(test_file):
        src = open(test_file, encoding="utf-8").read()
        test_count = sum(1 for l in src.splitlines() if l.lstrip().startswith("def test_"))
        if test_count >= 3:
            py_res = subprocess.run(
                [sys.executable, "-m", "pytest", "tests/test_validator.py", "-q"],
                cwd=WORKSPACE_DIR,
                capture_output=True,
                text=True,
                env={**os.environ, "PYTHONPATH": WORKSPACE_DIR},
            )
            tests_ok = py_res.returncode == 0
    check(
        tests_ok,
        "2.4 tests/test_validator.py has 3+ passing pytest unit tests.",
        "Write at least 3 test_* functions in tests/test_validator.py and verify with pytest.",
    )

    clean_tree = False
    if has_git and current_branch == "feat/payload-validator":
        st = subprocess.run(["git", "status", "--porcelain"], cwd=WORKSPACE_DIR, capture_output=True, text=True)
        clean_tree = st.returncode == 0 and st.stdout.strip() == ""
    check(
        clean_tree,
        "2.4 Feature branch feat/payload-validator has a clean committed working tree.",
        'Ensure venv/ is in .gitignore and run: git add . && git commit -m "feat: validator and tests"',
    )

    passed = sum(1 for ok, _, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()

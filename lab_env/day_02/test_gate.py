#!/usr/bin/env python3
"""
DAY 02 — Branching & 2-Line greet() Function Gate
Evaluates sequential sub-labs 2.1 -> 2.3 inside the student's cumulative project/ workspace.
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
    print("=== DAY 02 BRANCHING & GREET (2.1 -> 2.3) — Auto-Check Gate ===\n")

    # 2.1 — Verify Day 1 venv + .git intact and active branch is feat/hello
    venv_bins = [
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python3"),
        os.path.join(WORKSPACE_DIR, "venv", "Scripts", "python.exe"),
        os.path.join(WORKSPACE_DIR, ".venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, ".venv", "Scripts", "python.exe"),
    ]
    has_venv = any(os.path.isfile(p) for p in venv_bins)
    check(has_venv, "2.1 Day 1 virtual environment (venv/) is intact.", "Ensure Day 1 venv/ exists.")

    has_git = os.path.isdir(os.path.join(WORKSPACE_DIR, ".git"))
    current_branch = ""
    if has_git:
        br = subprocess.run(["git", "branch", "--show-current"], cwd=WORKSPACE_DIR, capture_output=True, text=True)
        current_branch = br.stdout.strip()
    check(
        has_git and current_branch == "feat/hello",
        f'2.1 Active Git branch is "feat/hello" (got "{current_branch or "none"}").',
        "Run: git checkout -b feat/hello",
    )

    # 2.2 — Add app/hello.py with greet(name)
    hello_path = os.path.join(WORKSPACE_DIR, "app", "hello.py")
    init_path = os.path.join(WORKSPACE_DIR, "app", "__init__.py")
    greet_ok = False
    if os.path.isfile(init_path) and os.path.isfile(hello_path):
        try:
            spec = importlib.util.spec_from_file_location("day02_hello", hello_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            fn = getattr(mod, "greet", None)
            if callable(fn):
                greet_ok = fn("Aarav") == "Hello, Aarav"
        except Exception as exc:
            check(False, f"2.2 app/hello.py failed to load: {exc}", "Fix syntax errors in app/hello.py.")
    check(
        greet_ok,
        '2.2 app/hello.py defines greet(name) returning "Hello, Aarav" for greet("Aarav").',
        'Create app/hello.py with: def greet(name: str) -> str: return f"Hello, {name}"',
    )

    # 2.3 — Run 1 Unit Test & Commit
    test_file = os.path.join(WORKSPACE_DIR, "tests", "test_hello.py")
    tests_ok = False
    if os.path.isfile(test_file):
        py_res = subprocess.run(
            [sys.executable, "-m", "pytest", "tests/test_hello.py", "-q"],
            cwd=WORKSPACE_DIR,
            capture_output=True,
            text=True,
            env={**os.environ, "PYTHONPATH": WORKSPACE_DIR},
        )
        tests_ok = py_res.returncode == 0
    check(
        tests_ok,
        "2.3 tests/test_hello.py passes under pytest.",
        'Create tests/test_hello.py with def test_greet(): assert greet("Aarav") == "Hello, Aarav"',
    )

    clean_commit = False
    if has_git and current_branch == "feat/hello":
        has_commit = subprocess.run(["git", "log", "-n", "1"], cwd=WORKSPACE_DIR, capture_output=True).returncode == 0
        st = subprocess.run(["git", "status", "--porcelain"], cwd=WORKSPACE_DIR, capture_output=True, text=True)
        clean_commit = has_commit and st.returncode == 0 and st.stdout.strip() == ""
    check(
        clean_commit,
        "2.3 Changes are committed cleanly on feat/hello.",
        'Run: git add . && git commit -m "feat: add greet function and test"',
    )

    passed = sum(1 for ok, _, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()

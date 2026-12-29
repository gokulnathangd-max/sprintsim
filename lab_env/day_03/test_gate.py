#!/usr/bin/env python3
"""
DAY 03 — Reading a File & 2-Line count_lines() Function Gate
Evaluates sequential sub-labs 3.1 -> 3.3 inside the student's cumulative project/ workspace.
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
    print("=== DAY 03 FILE READING & COUNT_LINES (3.1 -> 3.3) — Auto-Check Gate ===\n")

    # 3.1 — Verify Day 1 venv/.git intact and app/counter.py + tests/test_counter.py exist
    venv_bins = [
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, "venv", "bin", "python3"),
        os.path.join(WORKSPACE_DIR, "venv", "Scripts", "python.exe"),
        os.path.join(WORKSPACE_DIR, ".venv", "bin", "python"),
        os.path.join(WORKSPACE_DIR, ".venv", "Scripts", "python.exe"),
    ]
    check(any(os.path.isfile(p) for p in venv_bins), "3.1 Day 1 virtual environment (venv/) is intact.", "Ensure Day 1 venv/ exists.")

    init_path = os.path.join(WORKSPACE_DIR, "app", "__init__.py")
    counter_path = os.path.join(WORKSPACE_DIR, "app", "counter.py")
    test_file = os.path.join(WORKSPACE_DIR, "tests", "test_counter.py")
    files_ok = os.path.isfile(init_path) and os.path.isfile(counter_path) and os.path.isfile(test_file)
    check(
        files_ok,
        "3.1 app/__init__.py, app/counter.py, and tests/test_counter.py exist.",
        "Create app/counter.py and tests/test_counter.py inside project/.",
    )

    # 3.2 — Write count_lines(text) in app/counter.py
    notes_path = os.path.join(WORKSPACE_DIR, "notes.txt")
    count_ok = False
    if os.path.isfile(counter_path):
        try:
            spec = importlib.util.spec_from_file_location("day03_counter", counter_path)
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            fn = getattr(mod, "count_lines", None)
            if callable(fn):
                r1 = fn("a\nb\nc") == 3
                notes_text = open(notes_path, encoding="utf-8").read() if os.path.isfile(notes_path) else "Task 1\nTask 2\nTask 3\nTask 4"
                r2 = fn(notes_text) == 4
                count_ok = r1 and r2
        except Exception as exc:
            check(False, f"3.2 app/counter.py failed to load: {exc}", "Fix syntax errors in app/counter.py.")
    check(
        count_ok,
        '3.2 count_lines("a\\nb\\nc") == 3 and count_lines(notes.txt) == 4.',
        'Implement def count_lines(text: str) -> int: return len([l for l in text.splitlines() if l.strip()])',
    )

    # 3.3 — Run 1 Unit Test & Commit
    tests_ok = False
    if os.path.isfile(test_file):
        py_res = subprocess.run(
            [sys.executable, "-m", "pytest", "tests/test_counter.py", "-q"],
            cwd=WORKSPACE_DIR,
            capture_output=True,
            text=True,
            env={**os.environ, "PYTHONPATH": WORKSPACE_DIR},
        )
        tests_ok = py_res.returncode == 0
    check(
        tests_ok,
        "3.3 tests/test_counter.py passes under pytest.",
        'Add def test_count_lines(): assert count_lines("one\\ntwo") == 2 in tests/test_counter.py.',
    )

    has_git = os.path.isdir(os.path.join(WORKSPACE_DIR, ".git"))
    clean_commit = False
    if has_git:
        has_commit = subprocess.run(["git", "log", "-n", "1"], cwd=WORKSPACE_DIR, capture_output=True).returncode == 0
        st = subprocess.run(["git", "status", "--porcelain"], cwd=WORKSPACE_DIR, capture_output=True, text=True)
        clean_commit = has_commit and st.returncode == 0 and st.stdout.strip() == ""
    check(
        clean_commit,
        "3.3 Changes are committed cleanly in Git.",
        'Run: git add . && git commit -m "feat: add count_lines and test"',
    )

    passed = sum(1 for ok, _, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()

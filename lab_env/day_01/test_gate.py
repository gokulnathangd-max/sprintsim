# Day 1 Auto-Check Gate — test_gate.py
# Run: python test_gate.py
# Prints plain-English pass/fail messages. Never writes files or bypasses gates.

import json
import os
import sys

FIXTURES_PATH = os.path.join(os.path.dirname(__file__), "fixtures", "sample_grievances.json")
STARTER_PATH = os.path.join(os.path.dirname(__file__), "starter.py")

results = []  # list of (passed: bool, message: str)


def check(condition, message):
    results.append((condition, message))
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {message}")


def starter_has_real_code():
    """Return False if starter.py still contains only TODO/pass placeholders."""
    with open(STARTER_PATH, "r", encoding="utf-8") as f:
        content = f.read()

    # If the only non-comment lines are 'pass' or empty, the student hasn't coded yet.
    lines = []
    for line in content.splitlines():
        stripped = line.strip()
        if stripped == "" or stripped.startswith("#"):
            continue
        if stripped == "pass":
            continue
        lines.append(stripped)

    return len(lines) > 0


def load_starter_module():
    """Dynamically import starter.py so we can call its functions."""
    import importlib.util

    spec = importlib.util.spec_from_file_location("day01_starter", STARTER_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    print("=== Day 1 Auto-Check Gate ===\n")

    # Gate 1: Has the student replaced the TODO stubs?
    check(
        starter_has_real_code(),
        "starter.py contains real code (not just TODO placeholders).",
    )
    if not starter_has_real_code():
        print("\nReplace the # TODO lines in starter.py with real code, then run this gate again.")
        sys.exit(1)

    # Gate 2: Can we import the module without crashing?
    try:
        mod = load_starter_module()
        check(True, "starter.py imports without errors.")
    except Exception as exc:
        check(False, f"starter.py could not be imported: {exc}")
        print("\nFix the import error in starter.py, then run this gate again.")
        sys.exit(1)

    # Gate 3: Does validate_grievance exist and behave correctly?
    if not hasattr(mod, "validate_grievance"):
        check(False, "validate_grievance function is missing from starter.py.")
    else:
        fn = mod.validate_grievance

        # Test 1: valid grievance
        try:
            r = fn("Pothole on Main Street", "HIGH", 3)
            check(
                isinstance(r, dict) and r.get("valid") is True,
                "Valid grievance (text + HIGH severity + ward 3) is accepted.",
            )
        except Exception as exc:
            check(False, f"Valid grievance test crashed: {exc}")

        # Test 2: empty text
        try:
            r = fn("", "LOW", 1)
            check(
                isinstance(r, dict) and r.get("valid") is False and "empty" in r.get("message", "").lower(),
                "Empty grievance text is rejected with a clear message.",
            )
        except Exception as exc:
            check(False, f"Empty text test crashed: {exc}")

        # Test 3: invalid severity
        try:
            r = fn("Streetlight flickering", "URGENT", 2)
            check(
                isinstance(r, dict) and r.get("valid") is False and "severity" in r.get("message", "").lower(),
                "Invalid severity (URGENT) is rejected with a clear message.",
            )
        except Exception as exc:
            check(False, f"Invalid severity test crashed: {exc}")

        # Test 4: zero ward_id
        try:
            r = fn("Trash not collected", "MEDIUM", 0)
            check(
                isinstance(r, dict) and r.get("valid") is False and "ward" in r.get("message", "").lower(),
                "Ward ID 0 is rejected with a clear message.",
            )
        except Exception as exc:
            check(False, f"Zero ward_id test crashed: {exc}")

        # Test 5: negative ward_id
        try:
            r = fn("Graffiti on park wall", "LOW", -1)
            check(
                isinstance(r, dict) and r.get("valid") is False and "ward" in r.get("message", "").lower(),
                "Negative ward ID is rejected with a clear message.",
            )
        except Exception as exc:
            check(False, f"Negative ward_id test crashed: {exc}")

    # Gate 4: Does load_fixtures exist and return the fixture list?
    if not hasattr(mod, "load_fixtures"):
        check(False, "load_fixtures function is missing from starter.py.")
    else:
        try:
            fixtures = mod.load_fixtures()
            check(
                isinstance(fixtures, list) and len(fixtures) == 5,
                "load_fixtures() returns the 5 sample grievances from fixtures/.",
            )
        except Exception as exc:
            check(False, f"load_fixtures() crashed: {exc}")

    # Summary
    passed = sum(1 for ok, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")

    if passed == total:
        print("CLEARED — You may move to the next module.")
        sys.exit(0)
    else:
        print("NOT CLEARED — Fix the FAILED checks above, then run this gate again.")
        sys.exit(1)


if __name__ == "__main__":
    main()

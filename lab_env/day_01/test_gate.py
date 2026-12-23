#!/usr/bin/env python3
"""
DAY 01 — PROJECT INIT Auto-Check Gate
Run: python test_gate.py
Prints plain-English PASS/FAIL messages. Never writes files or bypasses gates.
"""

import os
import sys
import importlib.util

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
    spec = importlib.util.spec_from_file_location("day01_starter", STARTER_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    print("=== DAY 01 PROJECT INIT — Auto-Check Gate ===\n")

    # Gate 0: Has the student replaced the TODO stubs?
    check(
        starter_has_real_code(),
        "starter.py contains real code (not just TODO placeholders)."
    )
    if not starter_has_real_code():
        print("\nReplace the TODO lines in starter.py with real code, then run this gate again.")
        sys.exit(1)

    # Gate 1: Can we import the module without crashing?
    try:
        mod = load_starter_module()
        check(True, "starter.py imports without errors.")
    except Exception as exc:
        check(False, f"starter.py could not be imported: {exc}")
        print("\nFix the import error in starter.py, then run this gate again.")
        sys.exit(1)

    # Gate 2: Does init_project_spec exist and return a dict?
    if not hasattr(mod, "init_project_spec"):
        check(False, "init_project_spec function is missing from starter.py.")
        print("\n=== Gate Result: 0/6 checks passed ===")
        print("NOT CLEARED — Fix the FAILED checks above, then run this gate again.")
        sys.exit(1)

    try:
        spec = mod.init_project_spec()
        check(isinstance(spec, dict), "init_project_spec() returns a dictionary.")
    except Exception as exc:
        check(False, f"init_project_spec() crashed: {exc}")
        print("\n=== Gate Result: 0/6 checks passed ===")
        print("NOT CLEARED — Fix the FAILED checks above, then run this gate again.")
        sys.exit(1)

    # Now run the 6 specific validation checks
    if not isinstance(spec, dict):
        print("\n=== Gate Result: 0/6 checks passed ===")
        print("NOT CLEARED — Fix the FAILED checks above, then run this gate again.")
        sys.exit(1)

    # Check 1: Required dict keys
    required_keys = {"name", "version", "folders", "read_only"}
    missing_keys = required_keys - set(spec.keys())
    check(
        len(missing_keys) == 0,
        f"Required keys present: {', '.join(sorted(required_keys))}"
        + (f" (missing: {', '.join(sorted(missing_keys))})" if missing_keys else "")
    )

    # Check 2: Slug format on name
    name = spec.get("name", "")
    is_valid_slug = (
        isinstance(name, str)
        and len(name) >= 3
        and name.islower()
        and all(c.islower() or c == "-" or c.isdigit() for c in name)
        and " " not in name
        and not name.startswith("-")
        and not name.endswith("-")
    )
    check(
        is_valid_slug,
        f'Project name is a valid slug: "{name}" (lowercase, hyphens only, no spaces, >= 3 chars)'
    )

    # Check 3: Version exactly "0.1.0"
    version = spec.get("version", "")
    check(
        version == "0.1.0",
        f'Version is exactly "0.1.0" (got: "{version}")'
    )

    # Check 4: Folders contains src, data, tests
    folders = spec.get("folders", [])
    required_folders = {"src", "data", "tests"}
    has_required_folders = (
        isinstance(folders, list)
        and required_folders.issubset(set(folders))
        and all(isinstance(f, str) and f.islower() and " " not in f for f in folders)
    )
    missing_folders = required_folders - set(folders) if isinstance(folders, list) else required_folders
    check(
        has_required_folders,
        f'Folders include required: {", ".join(sorted(required_folders))}'
        + (f" (missing: {', '.join(sorted(missing_folders))})" if missing_folders else "")
    )

    # Check 5: Read-only includes README.md and sample_grievances.csv
    read_only = spec.get("read_only", [])
    required_readonly = {"README.md", "sample_grievances.csv"}
    has_required_readonly = (
        isinstance(read_only, list)
        and required_readonly.issubset(set(read_only))
    )
    missing_readonly = required_readonly - set(read_only) if isinstance(read_only, list) else required_readonly
    check(
        has_required_readonly,
        f'Read-only files include required: {", ".join(sorted(required_readonly))}'
        + (f" (missing: {', '.join(sorted(missing_readonly))})" if missing_readonly else "")
    )

    # Check 6: No forbidden names
    forbidden = {"passwords.txt", "temp.tmp", ".env"}
    all_names = set()
    if isinstance(folders, list):
        all_names.update(folders)
    if isinstance(read_only, list):
        all_names.update(read_only)
    found_forbidden = forbidden & all_names
    check(
        len(found_forbidden) == 0,
        f'No forbidden names in folders or read_only'
        + (f" (found: {', '.join(sorted(found_forbidden))})" if found_forbidden else "")
    )

    # Summary
    passed = sum(1 for ok, _ in results if ok)
    total = len(results)
    print(f"\n=== Gate Result: {passed}/{total} checks passed ===")

    if passed == total:
        print("CLEARED — Day 01 Project Init complete. You may proceed.")
        sys.exit(0)
    else:
        print("NOT CLEARED — Fix the FAILED checks above, then run this gate again.")
        sys.exit(1)


if __name__ == "__main__":
    main()
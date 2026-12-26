# DAY 01 — 0-to-1 Python Project Creation

Build a clean Python project from scratch across four sequential engineering milestones:

## 1.1 Environment Setup
- Create a Python virtual environment in the workspace root (`python3 -m venv venv` or `.venv`).
- Create `requirements.txt` listing `pytest`.

## 1.2 Project Scaffolding
Create the package and test directory structure:
- `app/__init__.py`
- `app/formatter.py`
- `tests/__init__.py`
- `tests/test_formatter.py`

## 1.3 Git Initialization
- Initialize a Git repository (`git init`).
- Stage and commit your initial project files (`git add . && git commit -m "chore: initial project scaffold"`).

## 1.4 Core Build & Tests
Implement `format_ticket_id(prefix: str, number: int) -> str` in `app/formatter.py`:
- Strip whitespace and uppercase `prefix` (e.g., `"acm"` -> `"ACM"`).
- Raise `ValueError` if `prefix` is empty/not a string, or if `number` is not a non-negative integer (booleans rejected).
- Zero-pad `number` to at least 3 digits (`format_ticket_id("ACM", 7)` -> `"ACM-007"`, `format_ticket_id("civic", 42)` -> `"CIVIC-042"`).

Write unit tests in `tests/test_formatter.py` covering valid formatting and `ValueError` cases, then click **Run & Evaluate Test Cases**.

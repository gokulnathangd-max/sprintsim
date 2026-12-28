# DAY 01 — 0-to-1 Python Engineering Project

Complete the four sequential engineering sub-labs inside your isolated workspace:

## 1.1 — Virtual Environment & Dependency Manifest
- Create a Python virtual environment: `python3 -m venv venv`
- Create `requirements.txt` declaring `pytest`

## 1.2 — Project Scaffolding & Filenames
- Create `app/__init__.py`
- Create `app/main.py`
- Create `tests/test_main.py`
- Ensure `README.md` exists
- Create `.gitignore` ignoring `venv/`

## 1.3 — Git Initialization & Clean Commit
- Run `git init`
- Stage your project files and create an initial commit (`git add . && git commit -m "chore: initial project scaffold"`)
- Confirm `venv/` is NOT tracked by Git (`git ls-files venv` is empty)

## 1.4 — Core Implementation & Unit Tests
- Implement `format_ticket_id(prefix: str, number: int) -> str` in `app/main.py` (e.g. `format_ticket_id("SPR", 1) == "SPR-001"`, raising `ValueError` on invalid inputs)
- Write at least 2 unit tests in `tests/test_main.py` and verify with `pytest tests/test_main.py`

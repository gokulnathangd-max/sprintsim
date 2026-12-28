# DAY 02 — Git Branching & REST API Schema Validation

Complete the four sequential sub-labs in your isolated Day 02 workspace:

## 2.1 — Environment & Main Branch Setup
- Run `python3 -m venv venv`
- Create `requirements.txt` declaring `pytest`
- Create `.gitignore` ignoring `venv/`
- Initialize Git on `main` (`git init -b main`) and make an initial commit

## 2.2 — Feature Branch (`feat/payload-validator`)
- Create and switch to `feat/payload-validator`: `git checkout -b feat/payload-validator`

## 2.3 — User Payload Schema Validator (`app/validator.py`)
Implement `validate_user_payload(payload: dict) -> dict`:
- `payload` must be a `dict`
- `name`: non-empty string after `.strip()`
- `email`: string containing `@` and `.` (no spaces)
- `role`: case-insensitive match in `{"ADMIN", "MENTOR", "STUDENT"}`
- Raise `ValueError` on any invalid field; otherwise return `{"name": clean_name, "email": clean_email_lower, "role": upper_role}`

## 2.4 — Unit Tests & Feature Branch Commit
- Write at least 3 `test_*` functions in `tests/test_validator.py`
- Run `pytest tests/test_validator.py`
- Commit your work cleanly on `feat/payload-validator`

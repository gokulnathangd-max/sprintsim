# DAY 02 — Branching & 2-Line `greet()` Function

You are working inside the same `project/` workspace from Day 1 (`venv/` and `.git/` are already set up).

## 2.1 — Create Feature Branch (`feat/hello`)
Create and switch to `feat/hello` from your existing repository:
```bash
git checkout -b feat/hello
```

## 2.2 — Add `greet(name)` in `app/hello.py`
Inside your existing `app/` folder, create `app/hello.py`:
```python
def greet(name: str) -> str:
    return f"Hello, {name}"
```

## 2.3 — Add `tests/test_hello.py`, Run `pytest` & Commit
Inside your existing `tests/` folder, create `tests/test_hello.py`:
```python
from app.hello import greet

def test_greet():
    assert greet("Aarav") == "Hello, Aarav"
```
Run `pytest`, then commit on `feat/hello`:
```bash
pytest tests/test_hello.py -v
git add .
git commit -m "feat: add greet function and test"
```

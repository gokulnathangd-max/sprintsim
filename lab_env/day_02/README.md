# DAY 02 — Branching & 2-Line `greet()` Function

## 2.1 — Create a Feature Branch
Initialize Git on `main` and switch to `feat/hello`:
```bash
git init -b main
git add .
git commit -m "chore: init main"
git checkout -b feat/hello
```

## 2.2 — Write `greet(name)` in `app/hello.py`
Create `app/__init__.py` and `app/hello.py`:
```python
def greet(name: str) -> str:
    return f"Hello, {name}"
```

## 2.3 — Run 1 Unit Test & Commit
Create `tests/test_hello.py`:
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

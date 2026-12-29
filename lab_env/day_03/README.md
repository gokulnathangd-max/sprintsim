# DAY 03 — Reading a File & 2-Line `count_lines()` Function

You are working inside your cumulative `project/` workspace alongside your Day 1 and Day 2 files (`venv/`, `.git/`, `app/hello.py`, and `notes.txt` are already present).

## 3.1 — Add `app/counter.py` & `tests/test_counter.py`
Create the new module and test file inside your existing `app/` and `tests/` folders:
```bash
touch app/counter.py tests/test_counter.py
```

## 3.2 — Write `count_lines(text)` in `app/counter.py`
Implement `count_lines(text: str) -> int` returning the number of non-empty lines:
```python
def count_lines(text: str) -> int:
    return len([l for l in text.splitlines() if l.strip()])
```
Test it on `notes.txt` (4 lines: `Task 1` .. `Task 4`).

## 3.3 — Run `pytest` & Commit
In `tests/test_counter.py`:
```python
from app.counter import count_lines

def test_count_lines():
    assert count_lines("one\ntwo") == 2
```
Run `pytest` and commit to your existing Git repository:
```bash
pytest tests/test_counter.py -v
git add .
git commit -m "feat: add count_lines and test"
```

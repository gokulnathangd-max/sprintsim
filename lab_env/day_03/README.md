# DAY 03 — Reading a File & 2-Line `count_lines()` Function

## 3.1 — Create `app/counter.py` & `tests/test_counter.py`
Create the package and test files:
```bash
mkdir -p app tests
touch app/__init__.py app/counter.py tests/test_counter.py
```

## 3.2 — Write `count_lines(text)` in `app/counter.py`
Implement `count_lines(text: str) -> int` returning the number of non-empty lines:
```python
def count_lines(text: str) -> int:
    return len([l for l in text.splitlines() if l.strip()])
```
Test it on `notes.txt` (4 lines: `Task 1` .. `Task 4`).

## 3.3 — Run 1 Unit Test & Commit
In `tests/test_counter.py`:
```python
from app.counter import count_lines

def test_count_lines():
    assert count_lines("one\ntwo") == 2
```
Run `pytest` and commit:
```bash
pytest tests/test_counter.py -v
git init
git add .
git commit -m "feat: add count_lines and test"
```

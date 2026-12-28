# DAY 03 — Bug Triage, Log Parser & Pull Request Readiness

Complete the four sequential sub-labs in your isolated Day 03 workspace:

## 3.1 — Seeded Log Inspection & Environment Setup
- Inspect `logs/app.log`
- Create `venv/` (`python3 -m venv venv`) and `requirements.txt` declaring `pytest`

## 3.2 — Incident Log Parser (`app/log_parser.py`)
Implement `parse_incident_log(log_text: str) -> dict`:
- Parse lines formatted as `<TIMESTAMP> <LEVEL> <SERVICE>: <MESSAGE>` (e.g. `2026-12-28T09:10:00Z ERROR billing-api: Timeout on charge`)
- Count `ERROR` and `WARN` entries overall and per service (ignore `INFO` and malformed/blank lines)
- Return:
  ```python
  {
      "totals": {"ERROR": ..., "WARN": ...},
      "by_service": {
          "billing-api": {"ERROR": ..., "WARN": ...},
      },
  }
  ```

## 3.3 — Export Structured Incident Report
- Write the parsed JSON output for `logs/app.log` to `output/incident_summary.json`

## 3.4 — Edge-Case Unit Tests (`tests/test_log_parser.py`)
- Write at least 2 `test_*` functions covering empty logs and malformed lines
- Run `pytest tests/test_log_parser.py`

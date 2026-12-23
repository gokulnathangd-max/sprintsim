# INTERNSHIP SYNOVERS 2026 — DAY 01 PROJECT INIT

## Lab Overview
**Module:** DAY_01_PROJECT_INIT  
**Duration:** 30 minutes  
**Marks:** 20  
**Task:** Implement `init_project_spec()` to define the project scaffold specification.

## Objective
Create a project specification dictionary that defines the structure for a new civic flow project. This spec will be used by downstream tooling to bootstrap the repository with the correct folders, files, and configuration.

## Files in This Lab

| File | Type | Description |
|------|------|-------------|
| `README.md` | Read-Only | This instruction file |
| `fixtures/sample_grievances.csv` | Read-Only | Sample grievance data (5 records) |
| `starter.py` | **Editable** | Implement `init_project_spec()` here |
| `test_gate.py` | Read-Only | Auto-check gate — run to verify your implementation |

## Specification Requirements

Your `init_project_spec()` function must return a dictionary with exactly these keys:

```python
{
    "name": "civicflow-lab",           # lowercase, hyphens only, >= 3 chars
    "version": "0.1.0",                # exact string "0.1.0"
    "folders": ["src", "data", "tests"],  # must contain these three
    "read_only": ["README.md", "sample_grievances.csv"]  # must include these two
}
```

### Validation Rules (enforced by test_gate.py)

1. **Required keys** — dict must contain `name`, `version`, `folders`, `read_only`
2. **Slug format** — `name` must be lowercase, hyphens only, no spaces, ≥ 3 chars
3. **Version** — must equal exactly `"0.1.0"`
4. **Folders** — must include `"src"`, `"data"`, `"tests"` (lowercase, no spaces)
5. **Read-only** — must include `"README.md"` and `"sample_grievances.csv"`
6. **Forbidden names** — `passwords.txt`, `temp.tmp`, `.env` must NOT appear in `folders` or `read_only`

## How to Run

1. Edit `starter.py` and implement the `init_project_spec()` function
2. Save the file
3. Run the gate check:
   ```bash
   python test_gate.py
   ```
4. Read the plain-English PASS/FAIL output
5. Fix any failures and re-run until all 6 checks pass

## AI Helper (Socratic Mode)
- Click "Ask Socratic AI" for hints only
- AI will NOT write code for you
- AI will NOT bypass gate checks
- Use hints to understand *why* a check fails

## Sample Data Format (fixtures/sample_grievances.csv)
```csv
text,severity,ward_id
"Pothole on Main Street near Ward 3",HIGH,3
"",LOW,1
"Streetlight flickering",URGENT,2
"Trash not collected",MEDIUM,0
"Graffiti on park wall",LOW,-1
```

---

**Start Date:** 23 Dec, 26  
**End Date:** 05 Jan, 27  
**Badges:** Project Initializer (earned on CLEARED)
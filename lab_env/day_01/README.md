# Day 1 — Corporate Basics (Virtual Lab)

## Daily Rhythm
1. **Short concept block** — read the zero-jargon analogy below.
2. **Guided TODO stub** — open `starter.py` and replace each `# TODO` with real code.
3. **Instant auto-check gate** — run `python test_gate.py` and read the plain-English pass/fail message.
4. **Quick review** — fix anything the gate flagged, re-run, then move to the next module.

---

## Concept Block: Frontend vs. Backend vs. Data (Kitchen Metaphor)

Imagine a restaurant that handles city grievance reports (potholes, streetlights, trash).

| Role in Restaurant | Role in Software | What it does |
|--------------------|------------------|--------------|
| **Waiter** | **Frontend** | Takes the order from the customer, brings it to the kitchen, and serves the food back. The customer only sees the waiter. |
| **Chef** | **Backend** | Receives the order ticket, cooks the meal, decides if ingredients are valid, and plates the result. Works behind the scenes. |
| **Pantry / Fridge** | **Data** | Stores all the ingredients (grievance records, user info, past tickets). Nothing happens here without the chef asking for something. |
| **Order Ticket** | **API** | The slip of paper the waiter writes on and hands to the chef. It carries the request in a format both sides understand. |
| **Taster** | **QA** | Samples the food before it reaches the customer. Sends it back if it's wrong. |
| **Health Inspector** | **Code Review** | Checks the kitchen process itself — clean stations, safe handling, proper rules — before the restaurant opens. |

**Why this matters on Day 1:** In SprintSim, you will play one of these roles (Backend Dev, Frontend Dev, QA Engineer, Tech Lead, DevOps). You cannot serve food (mark a ticket Done) until the chef cooked it, the pantry stocked it, and the taster approved it.

**Read-only files:** This `README.md` and everything under `fixtures/` must not be changed.

**Editable file:** `starter.py` — replace every `# TODO` with your own code.

---

## How to use this lab

1. Open `starter.py` in your editor.
2. Replace each `# TODO` line with working Python code.
3. Save the file.
4. Run: `python test_gate.py`
5. Read the plain-English result. If it says FAIL, fix `starter.py` and run again.
6. When the gate says CLEARED, your Day 1 lab is complete.

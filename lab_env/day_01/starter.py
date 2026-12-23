# Day 1 Editable Zone — starter.py
# Replace every # TODO line with real code.
# Do not change function names — the auto-check gate expects them.

VALID_SEVERITIES = ["LOW", "MEDIUM", "HIGH"]


# TODO: Write a function named validate_grievance that takes three arguments:
# text (str), severity (str), ward_id (int).
# It should return a dict with two keys: "valid" (bool) and "message" (str).
def validate_grievance(text, severity, ward_id):
    # TODO: If text is empty or only whitespace, return {"valid": False, "message": "Grievance text cannot be empty."}
    pass

    # TODO: If severity is not in VALID_SEVERITIES, return {"valid": False, "message": "Severity must be LOW, MEDIUM, or HIGH."}
    pass

    # TODO: If ward_id is not a positive integer (greater than 0), return {"valid": False, "message": "Ward ID must be a positive number."}
    pass

    # TODO: If all checks pass, return {"valid": True, "message": "Grievance is valid."}
    pass


# TODO: Write a function named load_fixtures that reads fixtures/sample_grievances.json
# and returns the Python list it contains.
def load_fixtures():
    pass

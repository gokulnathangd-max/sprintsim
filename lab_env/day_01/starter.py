# DAY 01 — PROJECT INIT
# Editable Zone: Implement init_project_spec() below.
# Do not change the function name — the auto-check gate expects it.

def init_project_spec():
    """
    Returns a project specification dictionary for the civic flow project.
    
    Required keys and constraints:
    - name: str, lowercase, hyphens only, no spaces, >= 3 chars (e.g., "civicflow-lab")
    - version: str, must be exactly "0.1.0"
    - folders: list[str], must include "src", "data", "tests" (lowercase, no spaces)
    - read_only: list[str], must include "README.md" and "sample_grievances.csv"
    
    Forbidden names (must NOT appear in folders or read_only):
    - "passwords.txt", "temp.tmp", ".env"
    """
    # TODO 1: project_name (lowercase, hyphens only, >= 3 chars, e.g., "civicflow-lab")
    project_name = ""
    
    # TODO 2: version ("0.1.0")
    version = ""
    
    # TODO 3: folders (["src", "data", "tests"])
    folders = []
    
    # TODO 4: read_only (["README.md", "sample_grievances.csv"])
    read_only = []
    
    return {
        "name": project_name,
        "version": version,
        "folders": folders,
        "read_only": read_only
    }


# DO NOT MODIFY BELOW THIS LINE
# The auto-check gate imports this module and calls init_project_spec()
if __name__ == "__main__":
    spec = init_project_spec()
    import json
    print(json.dumps(spec, indent=2))
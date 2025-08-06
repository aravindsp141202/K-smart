import json
def list_to_multiline_string(data):
    """
    If the LLM returns a list of gaps/action items, convert it to a bullet or numbered string.
    Otherwise, just ensure it's a string.
    """
    if isinstance(data, list):
        lines = []
        for i, item in enumerate(data, start=1):
            # If item is a dict with a 'desc' or 'description' key, handle gracefully:
            if isinstance(item, dict):
                desc = item.get("desc") or item.get("description") or str(item)
                lines.append(f"{i}. {desc}")
            else:
                lines.append(f"{i}. {item}")
        return "\n".join(lines)
    elif isinstance(data, dict):
        return json.dumps(data, indent=2)
    else:
        return str(data)
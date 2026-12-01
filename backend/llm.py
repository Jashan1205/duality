"""LLM itinerary via Gemini REST (no extra deps). Falls back to None on any failure."""
import json
import os
import urllib.request

MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")  # check current free-tier model names
VALID = {"A", "B", "both"}


def _prompt(dest: dict, days: int, a: dict, b: dict) -> str:
    return f"""Plan a {days}-day trip to {dest['name']} for two people with different tastes.
Person A: climate {a['climate']}, budget ${a['budget']}/day, vibes {a['vibes']}.
Person B: climate {b['climate']}, budget ${b['budget']}/day, vibes {b['vibes']}.
Rules: each day has 3 activities. Label each "A" (mainly for A's taste), "B" (mainly for B's taste) or "both".
Balance the day: roughly equal A and B activities across the trip, and at least one "both" per day.
Do not mention prices. Return ONLY JSON:
{{"days":[{{"day":1,"items":[{{"text":"...","forWho":"A"|"B"|"both"}}]}}]}}"""


def _validate(data: dict, days: int) -> list | None:
    try:
        out = []
        for i, d in enumerate(data["days"][:days]):
            items = [{"text": str(it["text"]), "forWho": it["forWho"]} for it in d["items"]]
            if not items or any(it["forWho"] not in VALID for it in items):
                return None
            out.append({"day": i + 1, "items": items})
        return out if len(out) == days else None
    except (KeyError, TypeError):
        return None


def generate(dest: dict, days: int, a: dict, b: dict) -> list | None:
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}"
    body = {"contents": [{"parts": [{"text": _prompt(dest, days, a, b)}]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.8}}
    req = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            text = json.load(r)["candidates"][0]["content"]["parts"][0]["text"]
        return _validate(json.loads(text), days)
    except Exception:
        return None


def fallback(dest: dict, days: int, a: dict, b: dict) -> list:
    """Deterministic plan from vibe tags so the demo never breaks."""
    pa = a["vibes"][0] if a["vibes"] else "sightseeing"
    pb = b["vibes"][0] if b["vibes"] else "sightseeing"
    name = dest["name"].split(",")[0]
    return [{"day": d, "items": [
        {"text": f"Morning {pa} activity in {name}", "forWho": "A"},
        {"text": f"Afternoon {pb} activity in {name}", "forWho": "B"},
        {"text": f"Local dinner and evening stroll in {name}", "forWho": "both"}]}
        for d in range(1, days + 1)]

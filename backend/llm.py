"""LLM itinerary via Gemini REST (no extra deps). Falls back to None on any failure."""
import json
import os
import time
import urllib.request

MODEL = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")  # check current free-tier model names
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


def _chat_json(prompt: str, validate):
    """Ask Gemini for a JSON object; return validate(parsed) or None on any failure."""
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return None
    url = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    body = {"model": MODEL, "temperature": 0.8, "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": prompt}]}
    req = urllib.request.Request(url, json.dumps(body).encode(),
                                 {"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                text = json.load(r)["choices"][0]["message"]["content"]
            return validate(json.loads(text))
        except Exception as e:
            print(f"LLM attempt {attempt + 1} failed:", repr(e)[:200])
            time.sleep(1.5)
    return None


def generate(dest: dict, days: int, a: dict, b: dict) -> list | None:
    return _chat_json(_prompt(dest, days, a, b), lambda data: _validate(data, days))


# ---- Photo spots & pose ideas (Gen Z, Instagram-able) ----
CURATED_POSES = {
    "Bali, Indonesia": [
        {"spot": "Tegallalang Rice Terraces", "pose": "Jungle-swing over the valley, dress flowing", "tip": "Arrive by 7am before the crowds; wear a flowy bright colour."},
        {"spot": "Gate of Heaven, Lempuyang", "pose": "Arms-out 'mirror' shot at the gate", "tip": "Queue is long, go at sunrise; the water-reflection is a staff trick."},
        {"spot": "Uluwatu Cliffs", "pose": "Back-to-camera sunset silhouette on the edge", "tip": "Golden hour; keep a safe distance from the drop."},
        {"spot": "Nusa Penida, Kelingking Beach", "pose": "T-rex cliff 'wide-angle' power pose", "tip": "Use the 0.5x lens and crouch low for the drama."},
    ],
    "Swiss Alps, Switzerland": [
        {"spot": "Lauterbrunnen Valley", "pose": "Candid walking shot with waterfalls behind", "tip": "Shoot from low with a long lens for that layered-mountain look."},
        {"spot": "Oeschinensee", "pose": "Rowboat flat-lay with feet in frame", "tip": "Go mid-morning when the lake is glass-still."},
        {"spot": "Jungfraujoch viewpoint", "pose": "Jacket-on, arms wide over the glacier", "tip": "Bring sunglasses, the snow glare is real."},
    ],
    "Goa, India": [
        {"spot": "Fort Aguada lighthouse", "pose": "Leaning on the red-stone wall, looking out to sea", "tip": "Late afternoon for warm light and fewer people."},
        {"spot": "Fontainhas Latin Quarter", "pose": "Twirl in front of a pastel-painted house", "tip": "Colourful doorways are best in the soft morning light."},
        {"spot": "Vagator Beach cliffs", "pose": "Seated silhouette at sunset, legs over the edge", "tip": "Sunset crowd, so grab your spot 40 minutes early."},
    ],
    "Manali, India": [
        {"spot": "Solang Valley", "pose": "Paragliding-style arms-out on the snow field", "tip": "Layer up in bright colours so you pop against the white."},
        {"spot": "Atal Tunnel / Sissu", "pose": "Walking away down the road, mountains ahead", "tip": "Go early on a weekday for an empty road."},
    ],
    "Cape Town, South Africa": [
        {"spot": "Table Mountain cable car", "pose": "Wind-in-hair, arms wide at the summit", "tip": "Check the 'tablecloth' cloud before you book."},
        {"spot": "Bo-Kaap", "pose": "Door-frame lean against a bright pastel wall", "tip": "Be respectful; it's a residential neighbourhood."},
        {"spot": "Boulders Beach", "pose": "Crouching candid with the penguins behind", "tip": "Stay at the boardwalk, no touching the penguins."},
    ],
    "Phuket, Thailand": [
        {"spot": "Phi Phi Islands, Maya Bay", "pose": "Wide shot from a longtail boat, hair flying", "tip": "Book the early boat for blue water and no crowds."},
        {"spot": "Promthep Cape", "pose": "Silhouette jump at sunset", "tip": "Burst mode + golden hour."},
        {"spot": "Old Phuket Town", "pose": "Sino-Portuguese shopfront stroll shot", "tip": "Sunday walking street is full of colour."},
    ],
}


def _generic_poses(dest: dict) -> list:
    name = dest["name"].split(",")[0]
    return [
        {"spot": f"{name} golden-hour viewpoint", "pose": "Back-to-camera, arms wide, looking out", "tip": "Shoot 45 minutes before sunset for the glow."},
        {"spot": f"Colourful street in {name}", "pose": "Candid mid-stride walking shot", "tip": "Ask your friend to burst-shoot while you walk."},
        {"spot": f"Best local café in {name}", "pose": "Flat-lay of your drink + the two of you laughing", "tip": "Window light beats any filter."},
        {"spot": f"{name} landmark", "pose": "Matching-outfit duo pose, one in front, one behind", "tip": "Go early so nobody photobombs."},
    ]


def _validate_poses(data: dict) -> list | None:
    out = []
    for p in data["poses"][:6]:
        out.append({"spot": str(p["spot"])[:80], "pose": str(p["pose"])[:140], "tip": str(p.get("tip", ""))[:160]})
    return out if len(out) >= 3 else None


def poses(dest: dict) -> list:
    prompt = f"""You are a Gen Z travel creator. List 4 famous, real, Instagram-able photo spots in or near {dest['name']},
each with a specific trendy pose idea for a duo (two friends or a couple) and a short practical tip (best time, lens, crowd).
Keep it casual and concise. Return ONLY JSON:
{{"poses":[{{"spot":"...","pose":"...","tip":"..."}}]}}"""
    got = _chat_json(prompt, _validate_poses)
    return got or CURATED_POSES.get(dest["name"]) or _generic_poses(dest)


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

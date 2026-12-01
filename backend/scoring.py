"""Plain, explainable scoring. No AI. Each person scores every destination 0-100."""
import json
from pathlib import Path

DESTINATIONS = json.loads((Path(__file__).parent / "destinations.json").read_text())
_DYNAMIC_DESTS: dict[str, dict] = {}

CLIMATE_ORDER = ["cold", "temperate", "warm", "tropical"]
W_CLIMATE, W_BUDGET, W_VIBE = 0.30, 0.30, 0.40


def climate_score(want: str, have: str) -> float:
    gap = abs(CLIMATE_ORDER.index(want) - CLIMATE_ORDER.index(have))
    return {0: 100, 1: 60, 2: 25}.get(gap, 0)


def budget_score(budget_per_day: float, cost: float) -> float:
    if cost <= budget_per_day:
        return 100
    over = (cost - budget_per_day) / budget_per_day
    return max(0.0, 100 - over * 100)  # 50% over budget -> 50


def vibe_score(wanted: list[str], tags: list[str]) -> float:
    if not wanted:
        return 100
    return 100 * len(set(wanted) & set(tags)) / len(wanted)


def score_person(person: dict, dest: dict) -> dict:
    c = climate_score(person["climate"], dest["climate"])
    b = budget_score(person["budget"], dest["costPerDay"])
    v = vibe_score(person["vibes"], dest["vibes"])
    return {"total": W_CLIMATE * c + W_BUDGET * b + W_VIBE * v, "climate": c, "budget": b, "vibe": v}


def blend(a: float, b: float) -> float:
    # average - half the gap == min(a, b): a trip is only as good as the less-happy person's score.
    return (a + b) / 2 - abs(a - b) / 2


def why(a: dict, b: dict, dest: dict) -> str:
    parts = []
    if a["vibe"] >= 50 and b["vibe"] >= 50:
        parts.append("matches both vibes")
    elif a["vibe"] > b["vibe"]:
        parts.append("Leans toward A's vibe")
    elif b["vibe"] > a["vibe"]:
        parts.append("Leans toward B's vibe")
    if a["budget"] == 100 and b["budget"] == 100:
        parts.append(f"fits both budgets (${dest['costPerDay']}/day)")
    elif min(a["budget"], b["budget"]) < 60:
        parts.append("stretches one budget")
    if a["climate"] == 100 and b["climate"] == 100:
        parts.append("perfect climate for both")
    elif abs(a["climate"] - b["climate"]) >= 60:
        parts.append("climate favours one of you")
    text = "; ".join(parts)
    return text[:1].upper() + text[1:] if text else "Balanced compromise"


def same_origin(person_a: dict, person_b: dict) -> str | None:
    orig_a = (person_a.get("origin") or "").strip()
    orig_b = (person_b.get("origin") or "").strip()
    if orig_a and orig_b and orig_a.lower() == orig_b.lower():
        return orig_a
    return None


def register_destinations(dests: list[dict]) -> None:
    for d in dests:
        if d.get("name"):
            _DYNAMIC_DESTS[d["name"]] = d


def rank(
    person_a: dict,
    person_b: dict,
    top: int = 5,
    local_only: bool = True,
    pool_override: list[dict] | None = None,
) -> list[dict]:
    pool = pool_override if pool_override is not None else DESTINATIONS
    if pool_override is None:
        shared = same_origin(person_a, person_b)
        if local_only and shared:
            local_pool = [d for d in DESTINATIONS if d.get("country", "").lower() == shared.lower()]
            if local_pool:
                pool = local_pool
    out = []
    for d in pool:
        a, b = score_person(person_a, d), score_person(person_b, d)
        out.append({
            "name": d["name"], "lat": d["lat"], "lng": d["lng"],
            "scoreA": round(a["total"]), "scoreB": round(b["total"]),
            "blendScore": round(blend(a["total"], b["total"])),
            "why": why(a, b, d),
            "breakdown": {
                "a": {"climate": round(a["climate"]), "budget": round(a["budget"]), "vibe": round(a["vibe"])},
                "b": {"climate": round(b["climate"]), "budget": round(b["budget"]), "vibe": round(b["vibe"])},
            },
        })
    return sorted(out, key=lambda x: (x["blendScore"], x["scoreA"] + x["scoreB"]), reverse=True)[:top]


def find(name: str) -> dict | None:
    return next((d for d in DESTINATIONS if d["name"] == name), None) or _DYNAMIC_DESTS.get(name)

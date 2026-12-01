import os
from typing import Literal
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import external
import llm
import scoring

# MOCK=1 (default) -> fixed fake responses so the frontend can build immediately.
MOCK = os.getenv("MOCK", "1") == "1"
_ITINERARY_CACHE: dict[tuple, dict] = {}
_CACHE_MAX = 256

app = FastAPI(title="VYBE")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


class Person(BaseModel):
    climate: Literal["cold", "temperate", "warm", "tropical"]
    budget: float = Field(gt=0, description="USD per day")
    vibes: list[Literal["beach", "mountains", "city", "adventure", "calm"]]
    origin: str = ""


class BlendIn(BaseModel):
    personA: Person
    personB: Person
    localOnly: bool = True


Relationship = Literal["friends", "besties", "couple"]


class PosesIn(BaseModel):
    destination: str
    relationship: Relationship = "friends"


class ItineraryIn(BaseModel):
    destination: str
    days: int = Field(ge=1, le=14)
    personA: Person
    personB: Person
    relationship: Relationship = "friends"


FAKE_BLEND = {"destinations": [
    {"name": "Bali, Indonesia", "lat": -8.4095, "lng": 115.1889, "scoreA": 82, "scoreB": 76, "blendScore": 76, "why": "Matches both vibes; fits both budgets ($70/day)", "breakdown": {"a": {"climate": 60, "budget": 100, "vibe": 85}, "b": {"climate": 100, "budget": 100, "vibe": 50}}},
    {"name": "Cape Town, South Africa", "lat": -33.9249, "lng": 18.4241, "scoreA": 74, "scoreB": 70, "blendScore": 70, "why": "Beach and mountains in one city", "breakdown": {"a": {"climate": 25, "budget": 100, "vibe": 100}, "b": {"climate": 60, "budget": 88, "vibe": 65}}},
    {"name": "Goa, India", "lat": 15.2993, "lng": 74.124, "scoreA": 80, "scoreB": 58, "blendScore": 58, "why": "Leans toward A's vibe", "breakdown": {"a": {"climate": 100, "budget": 100, "vibe": 50}, "b": {"climate": 60, "budget": 100, "vibe": 25}}},
]}

FAKE_ITINERARY = {
    "days": [
        {"day": 1, "items": [
            {"text": "Sunrise hike up the volcano", "forWho": "A"},
            {"text": "Beach club lunch", "forWho": "B"},
            {"text": "Sunset dinner on the cliffs", "forWho": "both"}]},
        {"day": 2, "items": [
            {"text": "Surf lesson", "forWho": "B"},
            {"text": "Rice terrace walk", "forWho": "A"},
            {"text": "Night market", "forWho": "both"}]},
    ],
    "cost": {"perDay": 70, "total": 140},
}


FAKE_POSES = [
    {"spot": "Tegallalang Rice Terraces", "pose": "Jungle-swing over the valley, dress flowing", "tip": "Arrive by 7am before the crowds."},
    {"spot": "Gate of Heaven, Lempuyang", "pose": "Arms-out 'mirror' shot at the gate", "tip": "Go at sunrise; the queue is long."},
    {"spot": "Uluwatu Cliffs", "pose": "Back-to-camera sunset silhouette", "tip": "Golden hour, keep a safe distance."},
    {"spot": "Nusa Penida, Kelingking Beach", "pose": "Wide-angle cliff power pose", "tip": "Use the 0.5x lens and crouch low."},
]
_POSES_CACHE: dict[tuple, list] = {}
TRIP_META = {k: {"label": v["label"], "blurb": v["blurb"]} for k, v in llm.TRIP_TYPES.items()}


MOCK_BOTH = {
    "friends": ["Street-food crawl at the night market", "Rooftop sunset drinks with the crew", "Beach club party night"],
    "besties": ["Cosy cafe and long chat", "Golden-hour matching-fit photo shoot", "Late-night snack run"],
    "couple": ["Candle-lit sunset dinner for two", "Private cliffside viewpoint", "Couples' spa afternoon"],
}


@app.get("/health")
def health():
    return {"ok": True, "mock": MOCK}


@app.get("/meta")
def meta():
    countries = [c["name"] for c in external.get_countries(scoring.DESTINATIONS)]
    rates = external.get_rates()
    return {"countries": countries, "rates": rates}


@app.post("/blend")
def blend(body: BlendIn):
    if MOCK:
        return FAKE_BLEND | {"localTrip": False, "origin": None}
    a, b = body.personA.model_dump(), body.personB.model_dump()
    shared = scoring.same_origin(a, b)
    pool_override = None
    local_trip = False
    if body.localOnly and shared:
        local_pool = external.get_country_destinations(shared, scoring.DESTINATIONS, use_llm=True)
        if local_pool:
            scoring.register_destinations(local_pool)
            pool_override = local_pool
            local_trip = True
    return {
        "destinations": scoring.rank(a, b, local_only=body.localOnly, pool_override=pool_override),
        "localTrip": local_trip,
        "origin": shared if local_trip else None,
    }


def _cache_key(dest_name: str, days: int, a: dict, b: dict, relationship: str = "friends") -> tuple:
    return (
        dest_name,
        days,
        relationship,
        a["climate"],
        a["budget"],
        tuple(sorted(a["vibes"])),
        b["climate"],
        b["budget"],
        tuple(sorted(b["vibes"])),
    )


@app.post("/itinerary")
def itinerary(body: ItineraryIn):
    dest = scoring.find(body.destination)
    if dest is None:
        raise HTTPException(404, f"Unknown destination: {body.destination}")
    cost = {"perDay": dest["costPerDay"], "total": dest["costPerDay"] * body.days}
    if MOCK:
        both = MOCK_BOTH[body.relationship]
        fake_days = []
        for i in range(body.days):
            day = FAKE_ITINERARY["days"][i % 2]
            items = [it if it["forWho"] != "both" else {"text": both[i % len(both)], "forWho": "both"} for it in day["items"]]
            fake_days.append({"day": i + 1, "items": items})
        return {"days": fake_days, "cost": cost, "tripType": TRIP_META[body.relationship]}
    a, b = body.personA.model_dump(), body.personB.model_dump()
    key = _cache_key(dest["name"], body.days, a, b, body.relationship)
    if key in _ITINERARY_CACHE:
        return _ITINERARY_CACHE[key]
    plan = llm.generate(dest, body.days, a, b, body.relationship)
    if plan is not None:
        result = {"days": plan, "cost": cost, "tripType": TRIP_META[body.relationship]}
        if len(_ITINERARY_CACHE) >= _CACHE_MAX:
            _ITINERARY_CACHE.pop(next(iter(_ITINERARY_CACHE)))
        _ITINERARY_CACHE[key] = result
        return result
    return {"days": llm.fallback(dest, body.days, a, b, body.relationship), "cost": cost, "tripType": TRIP_META[body.relationship]}


@app.post("/poses")
def poses(body: PosesIn):
    dest = scoring.find(body.destination)
    if dest is None:
        raise HTTPException(404, f"Unknown destination: {body.destination}")
    if MOCK:
        return {"poses": llm._with_style(FAKE_POSES, body.relationship)}
    key = (dest["name"], body.relationship)
    if key not in _POSES_CACHE:
        if len(_POSES_CACHE) >= _CACHE_MAX:
            _POSES_CACHE.pop(next(iter(_POSES_CACHE)))
        _POSES_CACHE[key] = llm.poses(dest, body.relationship)
    return {"poses": _POSES_CACHE[key]}

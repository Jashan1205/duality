"""Live external API clients with in-memory caching and deterministic fallbacks."""
import json
import os
import time
import urllib.parse
import urllib.request

HEADERS = {"User-Agent": "DreamTripBlender/1.0", "Content-Type": "application/json"}
VALID_CLIMATES = {"cold", "temperate", "warm", "tropical"}
VALID_VIBES = {"beach", "mountains", "city", "adventure", "calm"}

DEFAULT_RATES = {
    "USD": 1.0,
    "INR": 92.0,
    "EUR": 0.92,
    "GBP": 0.77,
    "JPY": 159.0,
    "CAD": 1.38,
    "AUD": 1.52,
}

_COUNTRIES_CACHE: list[dict] | None = None
_RATES_CACHE: tuple[float, dict[str, float]] | None = None
_COUNTRY_DEST_CACHE: dict[str, list[dict]] = {}


def _get_json(url: str, timeout: int = 8) -> dict | list:
    req = urllib.request.Request(url, headers={"User-Agent": "DreamTripBlender/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def _post_json(url: str, payload: dict, timeout: int = 8) -> dict:
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def get_countries(fallback_destinations: list[dict] | None = None) -> list[dict]:
    """Fetch real countries and coordinates from CountriesNow API (cached)."""
    global _COUNTRIES_CACHE
    if _COUNTRIES_CACHE is not None:
        return _COUNTRIES_CACHE
    try:
        res = _get_json("https://countriesnow.space/api/v0.1/countries/positions", timeout=8)
        items = res.get("data", []) if isinstance(res, dict) else []
        cleaned = sorted(
            [
                {"name": c["name"], "iso2": c.get("iso2", ""), "lat": float(c["lat"]), "lng": float(c["long"])}
                for c in items
                if c.get("name") and c.get("lat") is not None and c.get("long") is not None
            ],
            key=lambda x: x["name"],
        )
        if cleaned:
            _COUNTRIES_CACHE = cleaned
            return _COUNTRIES_CACHE
    except Exception as e:
        print("Countries API failed, using fallback:", repr(e)[:160])
    names = sorted({d.get("country", "") for d in (fallback_destinations or []) if d.get("country")})
    return [{"name": n, "iso2": "", "lat": 0.0, "lng": 0.0} for n in names]


def get_rates() -> dict[str, float]:
    """Fetch live USD exchange rates from Frankfurter API (cached 1 hour)."""
    global _RATES_CACHE
    now = time.time()
    if _RATES_CACHE and now - _RATES_CACHE[0] < 3600:
        return _RATES_CACHE[1]
    try:
        res = _get_json("https://api.frankfurter.app/latest?from=USD&to=INR,EUR,GBP,JPY,CAD,AUD", timeout=6)
        rates = {"USD": 1.0, **{k: float(v) for k, v in res.get("rates", {}).items()}}
        _RATES_CACHE = (now, rates)
        return rates
    except Exception as e:
        print("FX API failed, using defaults:", repr(e)[:160])
        return dict(DEFAULT_RATES)


def _climate_from_lat(lat: float) -> str:
    a = abs(lat)
    if a < 23.5:
        return "tropical"
    if a < 38:
        return "warm"
    if a < 55:
        return "temperate"
    return "cold"


def _fetch_real_cities(country: str, limit: int = 8) -> list[str]:
    try:
        res = _post_json("https://countriesnow.space/api/v0.1/countries/cities", {"country": country}, timeout=8)
        cities = res.get("data", []) if isinstance(res, dict) else []
        return [c for c in cities if isinstance(c, str) and c.strip()][:limit]
    except Exception:
        return []


def _validate_dests(items: list, country: str) -> list[dict]:
    out = []
    for it in items:
        try:
            name = str(it["name"]).strip()
            if country.lower() not in name.lower():
                name = f"{name}, {country}"
            climate = str(it["climate"]).lower()
            if climate not in VALID_CLIMATES:
                continue
            vibes = [v for v in it.get("vibes", []) if v in VALID_VIBES]
            if not vibes:
                vibes = ["city", "calm"]
            cost = max(25, min(400, round(float(it["costPerDay"]))))
            out.append({
                "name": name,
                "country": country,
                "lat": float(it["lat"]),
                "lng": float(it["lng"]),
                "climate": climate,
                "costPerDay": cost,
                "vibes": vibes,
            })
        except (KeyError, TypeError, ValueError):
            continue
    return out


def _gemini_country_dests(country: str, sample_cities: list[str]) -> list[dict]:
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return []
    model = os.getenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
    hint = f" Known cities include: {', '.join(sample_cities[:6])}." if sample_cities else ""
    prompt = (
        f"List 6 diverse real tourist destinations in {country}.{hint} "
        "Include a mix of climates/vibes if available (e.g. mountains, beach, city, adventure, calm). "
        "Return ONLY JSON: "
        '{"destinations":[{"name":"City, Country","lat":0.0,"lng":0.0,'
        '"climate":"cold"|"temperate"|"warm"|"tropical","costPerDay":80,'
        '"vibes":["beach"|"mountains"|"city"|"adventure"|"calm"]}]}'
    )
    body = {
        "model": model,
        "temperature": 0.3,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "user", "content": prompt}],
    }
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        json.dumps(body).encode(),
        {"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            text = json.load(r)["choices"][0]["message"]["content"]
        parsed = json.loads(text)
        return _validate_dests(parsed.get("destinations", []), country)
    except Exception as e:
        print("Country dest enrichment failed:", repr(e)[:160])
        return []


def _nominatim_city_coords(city: str, country: str) -> tuple[float, float] | None:
    try:
        q = urllib.parse.urlencode({"q": f"{city}, {country}", "format": "json", "limit": 1})
        res = _get_json(f"https://nominatim.openstreetmap.org/search?{q}", timeout=6)
        if res:
            return float(res[0]["lat"]), float(res[0]["lon"])
    except Exception:
        pass
    return None


def get_country_destinations(country: str, existing_pool: list[dict], use_llm: bool = True) -> list[dict]:
    """Return real destinations within `country` using JSON + live APIs (cached)."""
    local_existing = [d for d in existing_pool if d.get("country", "").lower() == country.lower()]
    if len(local_existing) >= 3:
        return local_existing

    key = country.lower()
    if key in _COUNTRY_DEST_CACHE:
        return _COUNTRY_DEST_CACHE[key]

    cities = _fetch_real_cities(country, limit=8)
    dests = _gemini_country_dests(country, cities) if use_llm else []

    if not dests and cities:
        country_pos = next((c for c in get_countries() if c["name"].lower() == key), None)
        base_lat = country_pos["lat"] if country_pos else 20.0
        base_lng = country_pos["lng"] if country_pos else 0.0
        built = []
        for city in cities[:5]:
            coords = _nominatim_city_coords(city, country)
            lat, lng = coords if coords else (base_lat, base_lng)
            built.append({
                "name": f"{city}, {country}",
                "country": country,
                "lat": lat,
                "lng": lng,
                "climate": _climate_from_lat(lat),
                "costPerDay": 90,
                "vibes": ["city", "calm", "adventure"],
            })
        dests = built

    combined = local_existing + [d for d in dests if d["name"] not in {x["name"] for x in local_existing}]
    if combined:
        _COUNTRY_DEST_CACHE[key] = combined[:6]
        return _COUNTRY_DEST_CACHE[key]
    return local_existing


import scoring


def test_balanced_beats_lopsided():
    """A balanced 70/70 destination must beat a lopsided 90/30 one."""
    assert scoring.blend(70, 70) == 70
    assert scoring.blend(90, 30) == 30
    assert scoring.blend(70, 70) > scoring.blend(90, 30)


def test_mountains_cold_vs_beach_tropical():
    """Opposite tastes should surface a bridge destination with both vibes."""
    a = {"climate": "cold", "budget": 120, "vibes": ["mountains", "adventure"]}
    b = {"climate": "tropical", "budget": 80, "vibes": ["beach", "calm"]}
    top = scoring.rank(a, b)
    assert len(top) == 5
    # Cape Town (warm, $90/day, mountains+beach+adventure) bridges both people
    assert top[0]["name"] in {"Cape Town, South Africa", "Bali, Indonesia"}
    assert min(top[0]["scoreA"], top[0]["scoreB"]) >= 60


def test_high_vs_low_budget():
    """A high-budget + low-budget pair should not get an expensive destination on top."""
    a = {"climate": "warm", "budget": 250, "vibes": ["beach", "calm"]}
    b = {"climate": "warm", "budget": 50, "vibes": ["beach", "city"]}
    top = scoring.rank(a, b)
    top_dest = scoring.find(top[0]["name"])
    assert top_dest is not None
    assert top_dest["costPerDay"] <= 90


def test_identical_tastes():
    """Identical preferences should yield a 100 blend score when a full match exists."""
    cold_a = {"climate": "cold", "budget": 200, "vibes": ["mountains", "adventure"]}
    top_cold = scoring.rank(cold_a, cold_a)
    assert top_cold[0]["blendScore"] == 100
    assert top_cold[0]["scoreA"] == 100
    assert top_cold[0]["scoreB"] == 100

    trop_a = {"climate": "tropical", "budget": 100, "vibes": ["beach", "calm"]}
    top_trop = scoring.rank(trop_a, trop_a)
    assert top_trop[0]["blendScore"] == 100
    assert top_trop[0]["scoreA"] == 100
    assert top_trop[0]["scoreB"] == 100


def test_rank_order_and_limit():
    a = {"climate": "temperate", "budget": 130, "vibes": ["city", "mountains"]}
    b = {"climate": "warm", "budget": 110, "vibes": ["beach", "city"]}
    top = scoring.rank(a, b)
    assert len(top) == 5
    keys = [(d["blendScore"], d["scoreA"] + d["scoreB"]) for d in top]
    assert keys == sorted(keys, reverse=True)


def test_same_origin_returns_local_trips():
    """When both people share the same origin and local_only=True, only in-country trips are returned."""
    a = {"climate": "cold", "budget": 100, "vibes": ["mountains", "adventure"], "origin": "India"}
    b = {"climate": "tropical", "budget": 80, "vibes": ["beach", "calm"], "origin": "India"}
    local = scoring.rank(a, b, local_only=True)
    assert len(local) == 5
    assert all(d["name"].endswith(", India") for d in local)

    # Different origins should still search globally
    b_diff = {**b, "origin": "United States"}
    global_res = scoring.rank(a, b_diff, local_only=True)
    assert not all(d["name"].endswith(", India") for d in global_res)


# VYBE
### Two moods. One move.

> **Problem Statement 14:** *"One loves mountains, the other loves beaches. Find trips that make both happy."*

**VYBE** helps two travelers with conflicting tastes find destinations where **both** people have a great time. It then generates a balanced day-by-day itinerary that mixes both of their picks, tuned to whether you're **friends, best friends or a couple**.

### Features
- **Fair blending:** destinations ranked so the less-happy traveler sets the bar (see below).
- **Trip type:** Friends (squad trip), Best friends (bestie getaway) or Couple (romantic escape) changes the hangout spots and trip style.
- **Pose playbook:** famous photo spots at the destination with a pose idea for your type of duo, made for the Gen Z scroll.
- **PDF export:** download a themed trip plan (itinerary, costs, pose playbook).
- **Scrollable site:** hero, how it works, frosted-glass traveler cards, ranked destinations with a map, and the itinerary.

---

## How Blending Works (No AI Black Box)

Destination scoring is **100% deterministic, explainable Python** (`backend/scoring.py`):

1. **Per-person destination score (0–100):**
   - **30% Climate** — exact match = 100, 1 step away = 60, 2 steps = 25, opposite = 0 (`cold ↔ temperate ↔ warm ↔ tropical`)
   - **30% Budget** — 100 if `costPerDay <= budget`, penalized proportionally above budget
   - **40% Vibe** — fraction of the person's selected vibes (`beach`, `mountains`, `city`, `adventure`, `calm`) present at the destination

2. **Blend score (fairness over averages):**
   $$\text{blendScore} = \frac{A + B}{2} - \frac{|A - B|}{2} = \min(A, B)$$
   Ties are broken by $A + B$.

   **Why not a simple average?** Consider two destinations:
   - **Destination X:** Person A scores **90**, Person B scores **30** → average is 60, **blendScore = 30**
   - **Destination Y:** Person A scores **70**, Person B scores **70** → average is 70, **blendScore = 70**

   Even if a lopsided spot thrilled one person, `blendScore` ensures the balanced **70/70** destination beats the lopsided **90/30** one—because a trip is only as good as the less-happy traveler's experience.

---

## Where AI Is Used (and Where It Isn't)

- **Destination ranking & scoring:** Pure code (`backend/scoring.py`) over a curated dataset (`backend/destinations.json`).
- **Trip cost estimates:** Pure math (`costPerDay × days` from `destinations.json`). The AI never guesses prices.
- **Day-by-day itinerary (`POST /itinerary`):** Uses Gemini (`backend/llm.py`, `gemini-3.1-flash-lite` via OpenAI-compatible REST) to generate 3 activities per day tagged `For A`, `For B`, or `For both`, styled by the `relationship` (`friends`, `besties`, `couple`). Results are validated, retried once on failure, cached in memory by `(destination, days, relationship, personA, personB)`, and backed by a deterministic fallback so the app never breaks if the LLM is unavailable.
- **Pose playbook (`POST /poses`):** Gemini suggests famous photo spots and duo poses for the destination and relationship. Falls back to hand-curated spots, then to generic ones.

---

## Architecture

```
duality/
├── AGENTS.md                 # Shared API contract
├── backend/
│   ├── main.py               # FastAPI app (/health, /meta, /blend, /itinerary, /poses + in-memory caches)
│   ├── scoring.py            # Deterministic 30/30/40 scoring + blend math
│   ├── destinations.json     # 15 curated destinations (lat, lng, climate, costPerDay, vibes)
│   ├── llm.py                # Gemini itinerary + pose ideas, trip types, validation, deterministic fallback
│   ├── test_scoring.py       # Pytest suite verifying balance & edge-case pairs
│   └── requirements.txt
└── frontend/
    └── src/
        ├── App.jsx           # Scrolling site: hero, steps, planner, results, itinerary, poses
        ├── PersonForm.jsx    # Frosted-glass traveler card: climate, budget slider, vibe chips
        ├── pdf.js            # Themed trip-plan PDF export (jsPDF)
        ├── MapView.jsx       # Leaflet map + OpenStreetMap pins
        ├── api.js            # Fetch client with timeouts & HTTP/network error handling
        └── index.css         # VYBE theme (teal, frosted glass, responsive)
```

---

## How to Run Locally

### 1. Backend
```bash
cd backend
pip install -r requirements.txt
MOCK=0 GEMINI_API_KEY=your_key_here uvicorn main:app --port 8000
```
*(On Windows Command Prompt, use `set MOCK=0` and `set GEMINI_API_KEY=your_key_here` before `python -m uvicorn main:app --port 8000`.)*
*(Omit `MOCK=0` or set `MOCK=1` to run with fixed mock responses. On Windows PowerShell, use `$env:MOCK="0"; $env:GEMINI_API_KEY="your_key_here"; python -m uvicorn main:app --port 8000`.)*

Run scoring tests:
```bash
cd backend
pytest -v
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Set `VITE_API` if your backend runs on a different URL.


---

## Deploying

**Backend (Render):** push the repo to GitHub, then in Render choose *New → Blueprint* and select the repo. `render.yaml` sets everything up; paste your `GEMINI_API_KEY` when asked. You'll get a URL like `https://vybe-api.onrender.com`. Check `/health`.

**Frontend (Vercel):** import the repo, set **Root Directory** to `frontend`, and add the environment variable `VITE_API` = your backend URL (https, no trailing slash). Deploy. If you change `VITE_API` later, redeploy, since it's baked in at build time.

The free Render tier sleeps when idle; the first request can take 30-60 s. Open `/health` before a demo to wake it.

# VYBE ("Two moods. One move."): API contract (PS 14)

Stack: React (Vite) frontend, FastAPI backend (`backend/`). Run: `cd backend && uvicorn main:app --reload --port 8000`.
`MOCK=1` (default) returns fixed fake responses in the exact final shape. `MOCK=0` uses real scoring.

Person = `{ climate: "cold"|"temperate"|"warm"|"tropical", budget: number (USD/day), vibes: ("beach"|"mountains"|"city"|"adventure"|"calm")[], origin?: string }`

## POST /blend
IN:  `{ personA: Person, personB: Person, localOnly?: boolean }`
OUT: `{ destinations: [{ name, lat, lng, scoreA, scoreB, blendScore, why, breakdown: { a: { climate, budget, vibe }, b: { climate, budget, vibe } } }], localTrip?: boolean, origin?: string | null }` (sorted best-first, top 5)

## POST /itinerary
IN:  `{ destination: string (a name from /blend), days: 1-14, personA, personB, relationship?: "friends"|"besties"|"couple" (default "friends") }`
OUT: `{ days: [{ day, items: [{ text, forWho: "A"|"B"|"both" }] }], cost: { perDay, total }, tripType: { label, blurb } }`
`relationship` changes the trip style and the hangout spots (squad / bestie / romantic).

## POST /poses
IN:  `{ destination: string (a name from /blend), relationship?: "friends"|"besties"|"couple" }`
OUT: `{ poses: [{ spot, pose, tip }] }` (3-6 famous photo spots with a duo pose idea and a short tip; Gemini with curated/generic fallback; used on the page and in the PDF export)

Scoring: per person 0-100 = 30% climate + 30% budget + 40% vibe. blend = average - half the gap (= min of the two); ties broken by sum.
Do not change a field name without telling the other person.

## Run locally
Backend: `cd backend && pip install -r requirements.txt && MOCK=0 GEMINI_API_KEY=... uvicorn main:app --port 8000`
Frontend: `cd frontend && npm install && npm run dev` (open http://localhost:5173; set `VITE_API` to change the backend URL)

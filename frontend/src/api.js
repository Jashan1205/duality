const API = import.meta.env.VITE_API || 'http://localhost:8000'

async function post(path, body) {
  const r = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`${path} failed (${r.status})`)
  return r.json()
}

export const blend = (personA, personB) => post('/blend', { personA, personB })
export const itinerary = (destination, days, personA, personB) =>
  post('/itinerary', { destination, days, personA, personB })

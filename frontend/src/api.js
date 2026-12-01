const API = import.meta.env.VITE_API || 'http://localhost:8000'

async function post(path, body, timeoutMs = 15000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const r = await fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    if (!r.ok) {
      let detail = ''
      try {
        const data = await r.json()
        detail = data?.detail ? `: ${data.detail}` : ''
      } catch {
        // ignore non-JSON error bodies
      }
      const err = new Error(`${path} failed (${r.status}${detail})`)
      err.status = r.status
      throw err
    }
    return await r.json()
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Request timed out')
      timeoutErr.isTimeout = true
      throw timeoutErr
    }
    if (!err.status) {
      err.isNetwork = true
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function meta() {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const r = await fetch(API + '/meta', { signal: ctrl.signal })
    if (!r.ok) return null
    return await r.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export const blend = (personA, personB, localOnly = true) =>
  post('/blend', { personA, personB, localOnly }, 25000)
export const itinerary = (destination, days, personA, personB, relationship = 'friends') =>
  post('/itinerary', { destination, days, personA, personB, relationship }, 35000)

export const poses = (destination, relationship = 'friends') =>
  post('/poses', { destination, relationship }, 30000)

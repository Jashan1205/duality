import { useEffect, useState } from 'react'
import PersonForm from './PersonForm.jsx'
import MapView from './MapView.jsx'
import { blend, itinerary, meta } from './api.js'
import { CURRENCIES, ORIGINS, formatMoney } from './options.js'

function formatWhy(text, nameA, nameB) {
  return String(text || '')
    .replace(/\bA's\b/g, `${nameA}'s`)
    .replace(/\bB's\b/g, `${nameB}'s`)
}

function friendlyError(err) {
  if (err?.status === 404) {
    return 'That destination is unknown to the server (404). Try clicking "Find our trip" again to refresh.'
  }
  if (err?.status === 501) {
    return 'Itinerary planning is not implemented on the server right now (501).'
  }
  if (err?.isTimeout) {
    return 'The trip planner is taking longer than expected. Please try again in a moment.'
  }
  if (err?.isNetwork) {
    return 'Could not reach the backend server. Make sure it is running on port 8000.'
  }
  return err?.message || 'Something went wrong. Please try again.'
}

export default function App() {
  const [nameA, setNameA] = useState('')
  const [nameB, setNameB] = useState('')
  const [a, setA] = useState({ climate: 'cold', budget: 120, vibes: ['mountains', 'adventure'], origin: '' })
  const [b, setB] = useState({ climate: 'tropical', budget: 80, vibes: ['beach', 'calm'], origin: '' })
  const [days, setDays] = useState(3)
  const [currency, setCurrency] = useState('USD')
  const [countries, setCountries] = useState(ORIGINS)
  const [rates, setRates] = useState(null)
  const [localOnly, setLocalOnly] = useState(true)

  useEffect(() => {
    meta().then((data) => {
      if (Array.isArray(data?.countries) && data.countries.length) setCountries(data.countries)
      if (data?.rates) setRates(data.rates)
    })
  }, [])
  const [results, setResults] = useState([])
  const [localInfo, setLocalInfo] = useState({ localTrip: false, origin: null })
  const [selected, setSelected] = useState(null)
  const [plan, setPlan] = useState(null)
  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')

  const displayA = nameA.trim() || 'Traveler 1'
  const displayB = nameB.trim() || 'Traveler 2'
  const whoLabel = { A: `For ${displayA}`, B: `For ${displayB}`, both: 'For both' }
  const missingVibes = !a.vibes.length || !b.vibes.length
  const sameOrigin = Boolean(a.origin && b.origin && a.origin === b.origin)

  const run = async (fn) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading('')
    }
  }

  const find = () => {
    if (missingVibes) return
    setLoading('blend')
    setPlan(null)
    setSelected(null)
    run(async () => {
      const data = await blend(a, b, localOnly)
      const list = Array.isArray(data?.destinations) ? data.destinations : []
      setResults(list)
      setLocalInfo({ localTrip: Boolean(data?.localTrip), origin: data?.origin || null })
      if (!list.length) {
        setError('No destinations matched those preferences. Try adjusting your vibes or budget.')
      }
    })
  }

  const plan_ = (name) => {
    setSelected(name)
    setLoading('plan')
    setPlan(null)
    run(async () => setPlan(await itinerary(name, days, a, b)))
  }

  return (
    <div className="page">
      <section className="hero">
        <nav className="nav">
          <div className="brand">
            <img src="/favicon.jpeg" alt="Dream Trip Blender" className="site-logo" />
            <span>dream trip blender</span>
          </div>
          <div className="nav-links">
            <a href="#blender">Blend</a>
            {results.length > 0 && <a href="#results">Destinations</a>}
            {(plan || loading === 'plan') && <a href="#itinerary">Itinerary</a>}
            <a href="#blender" className="nav-pill">Start Planning</a>
          </div>
        </nav>

        <div className="hero-inner">
          <span className="hero-eyebrow">Fair travel matching for two</span>
          <h1>Planning a trip together?</h1>
          <p>
            One loves cold mountains, the other loves warm beaches. Blend both of your tastes into
            destinations and a balanced day-by-day plan that makes <b>both</b> happy.
          </p>
        </div>

        <a href="#blender" className="scroll-cue" aria-label="Scroll to trip blender">
          <span className="mouse-icon" aria-hidden="true">↓</span>
          <span>Scroll</span>
        </a>
      </section>

      <main id="blender">
        <div className="workspace">
          <div className="grid2">
            <PersonForm
              name={nameA}
              onNameChange={setNameA}
              placeholder="First traveler's name"
              fallbackBadge="1"
              tone="a"
              value={a}
              onChange={setA}
              currency={currency}
              countries={countries}
              rates={rates}
            />
            <PersonForm
              name={nameB}
              onNameChange={setNameB}
              placeholder="Second traveler's name"
              fallbackBadge="2"
              tone="b"
              value={b}
              onChange={setB}
              currency={currency}
              countries={countries}
              rates={rates}
            />
          </div>

          <div className="actions card">
            <label className="days">Days
              <input type="number" min="1" max="14" value={days}
                onChange={(e) => setDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))} />
            </label>
            <label className="days">Currency
              <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
            </label>
            {sameOrigin && (
              <label className="local-toggle">
                <input type="checkbox" checked={localOnly} onChange={(e) => setLocalOnly(e.target.checked)} />
                <span>Local trips in <b>{a.origin}</b> only</span>
              </label>
            )}
            <button className="primary" onClick={find} disabled={missingVibes || Boolean(loading)}>
              {loading === 'blend' ? 'Blending…' : 'Find our trip'}
            </button>
          </div>
          {missingVibes && (
            <p className="hint">Pick at least one vibe for both {displayA} and {displayB} to find a blended trip.</p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>

        {results.length > 0 && (
          <div id="results" className="grid2 results">
            <section>
              <h2>
                {localInfo.localTrip
                  ? <>Local trips in {localInfo.origin} <span className="top">In-country</span></>
                  : 'Best for both of you'}
              </h2>
              {results.map((d, i) => (
                <article key={d.name} className={`card dest ${selected === d.name ? 'sel' : ''}`}>
                  <div className="dest-head">
                    <h3>{i === 0 && <span className="top">Top pick</span>} {d.name}</h3>
                    <div className="blend"><b>{d.blendScore}</b><small>blend</small></div>
                  </div>
                  <div className="bar"><span className="ba" style={{ width: d.scoreA + '%' }} /><em>{displayA} {d.scoreA}</em></div>
                  <div className="bar"><span className="bb" style={{ width: d.scoreB + '%' }} /><em>{displayB} {d.scoreB}</em></div>
                  <p className="why">{formatWhy(d.why, displayA, displayB)}</p>
                  {d.breakdown && (
                    <div className="breakdown">
                      <div>
                        <span className="who-pill a">{displayA}</span>
                        <span>Climate {d.breakdown.a.climate}</span>
                        <span>Budget {d.breakdown.a.budget}</span>
                        <span>Vibe {d.breakdown.a.vibe}</span>
                      </div>
                      <div>
                        <span className="who-pill b">{displayB}</span>
                        <span>Climate {d.breakdown.b.climate}</span>
                        <span>Budget {d.breakdown.b.budget}</span>
                        <span>Vibe {d.breakdown.b.vibe}</span>
                      </div>
                    </div>
                  )}
                  <button onClick={() => plan_(d.name)} disabled={loading === 'plan'}>
                    {loading === 'plan' && selected === d.name ? 'Planning…' : 'Plan this trip'}
                  </button>
                </article>
              ))}
            </section>
            <section className="sticky">
              <MapView destinations={results} selected={selected} onSelect={plan_} />
            </section>
          </div>
        )}

        {loading === 'plan' && (
          <section id="itinerary" className="itin" aria-busy="true" aria-live="polite">
            <h2>Planning your {days}-day trip to {selected}…</h2>
            <div className="cost card skel-cost">
              <div className="skel skel-line" />
              <div className="skel skel-line" />
            </div>
            <div className="days-grid">
              {Array.from({ length: days }, (_, i) => (
                <div className="card day" key={i}>
                  <div className="skel skel-title" />
                  <div className="skel skel-item" />
                  <div className="skel skel-item" />
                  <div className="skel skel-item short" />
                </div>
              ))}
            </div>
          </section>
        )}

        {plan && (
          <section id="itinerary" className="itin">
            <h2>{selected}: {plan.days.length}-day plan</h2>
            <div className="cost card">
              <div>
                <small>Per day</small>
                <b>{formatMoney(plan.cost.perDay, currency, rates)}</b>
                {currency !== 'USD' && <small>${plan.cost.perDay} USD</small>}
              </div>
              <div>
                <small>Estimated total (per person)</small>
                <b>{formatMoney(plan.cost.total, currency, rates)}</b>
                {currency !== 'USD' && <small>${plan.cost.total} USD</small>}
              </div>
            </div>
            <div className="days-grid">
              {plan.days.map((d) => (
                <div className="card day" key={d.day}>
                  <h3>Day {d.day}</h3>
                  {d.items.map((it, i) => (
                    <div key={i} className={`item ${it.forWho}`}>
                      <span className="tag">{whoLabel[it.forWho] || it.forWho}</span> {it.text}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

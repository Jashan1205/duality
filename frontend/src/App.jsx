import { useState } from 'react'
import PersonForm from './PersonForm.jsx'
import MapView from './MapView.jsx'
import { blend, itinerary } from './api.js'

const WHO = { A: 'For A', B: 'For B', both: 'For both' }

export default function App() {
  const [a, setA] = useState({ climate: 'cold', budget: 120, vibes: ['mountains', 'adventure'] })
  const [b, setB] = useState({ climate: 'tropical', budget: 80, vibes: ['beach', 'calm'] })
  const [days, setDays] = useState(3)
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [plan, setPlan] = useState(null)
  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')

  const run = async (fn) => {
    setError('')
    try { await fn() } catch (e) { setError(e.message + '. Is the backend running on port 8000?') }
    setLoading('')
  }

  const find = () => { setLoading('blend'); setPlan(null); setSelected(null)
    run(async () => setResults((await blend(a, b)).destinations)) }

  const plan_ = (name) => { setSelected(name); setLoading('plan'); setPlan(null)
    run(async () => setPlan(await itinerary(name, days, a, b))) }

  return (
    <main>
      <header>
        <h1>Dream Trip Blender</h1>
        <p>One loves mountains, the other loves beaches. Find trips that make <b>both</b> happy.</p>
      </header>

      <div className="grid2">
        <PersonForm label="A" tone="a" value={a} onChange={setA} />
        <PersonForm label="B" tone="b" value={b} onChange={setB} />
      </div>

      <div className="actions">
        <label className="days">Days
          <input type="number" min="1" max="14" value={days}
            onChange={(e) => setDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))} />
        </label>
        <button className="primary" onClick={find} disabled={!a.vibes.length || !b.vibes.length || loading}>
          {loading === 'blend' ? 'Blending…' : 'Find our trip'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      {results.length > 0 && (
        <div className="grid2 results">
          <section>
            <h2>Best for both of you</h2>
            {results.map((d, i) => (
              <article key={d.name} className={`card dest ${selected === d.name ? 'sel' : ''}`}>
                <div className="dest-head">
                  <h3>{i === 0 && <span className="top">Top pick</span>} {d.name}</h3>
                  <div className="blend"><b>{d.blendScore}</b><small>blend</small></div>
                </div>
                <div className="bar"><span className="ba" style={{ width: d.scoreA + '%' }} /><em>A {d.scoreA}</em></div>
                <div className="bar"><span className="bb" style={{ width: d.scoreB + '%' }} /><em>B {d.scoreB}</em></div>
                <p className="why">{d.why}</p>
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

      {plan && (
        <section className="itin">
          <h2>{selected}: {plan.days.length}-day plan</h2>
          <div className="cost card">
            <div><small>Per day</small><b>${plan.cost.perDay}</b></div>
            <div><small>Estimated total (per person)</small><b>${plan.cost.total}</b></div>
          </div>
          <div className="days-grid">
            {plan.days.map((d) => (
              <div className="card day" key={d.day}>
                <h3>Day {d.day}</h3>
                {d.items.map((it, i) => (
                  <div key={i} className={`item ${it.forWho}`}>
                    <span className="tag">{WHO[it.forWho]}</span> {it.text}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}

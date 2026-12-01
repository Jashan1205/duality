import { useCallback, useEffect, useRef, useState } from 'react'
import PersonForm from './PersonForm.jsx'
import MapView from './MapView.jsx'
import { blend, itinerary, meta, poses as fetchPoses } from './api.js'
import { exportTripPdf } from './pdf.js'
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

function Reveal({ as: Tag = 'div', className = '', delay = 0, children, ...rest }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setSeen(true)
      return undefined
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true)
          io.disconnect()
        }
      },
      { threshold: 0.1 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag ref={ref} className={`reveal ${seen ? 'in' : ''} ${className}`.trim()} style={{ '--d': `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  )
}

const RELATIONSHIPS = [
  { id: 'friends', label: 'Friends', hint: 'Social, lively, food crawls' },
  { id: 'besties', label: 'Best friends', hint: 'Cosy chats, photo shoots' },
  { id: 'couple', label: 'Couple', hint: 'Romantic, slow, scenic' },
]

const STEPS = [
  ['01', 'Tell us your tastes', 'Each of you picks a climate, a daily budget and the vibes you love. No compromising yet.'],
  ['02', 'We blend, fairly', 'Every destination is scored for both of you. The best trip is the one neither person loses out on.'],
  ['03', 'Get a day-by-day plan', 'Pick a destination and get an itinerary that balances activities for each of you, with costs.'],
]

function Wave({ flip = false, fill }) {
  return (
    <svg className={`wave ${flip ? 'flip' : ''}`} viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
      <path fill={fill} d="M0,64 C240,120 480,0 760,40 C1040,80 1200,110 1440,50 L1440,120 L0,120 Z" />
    </svg>
  )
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
  const [results, setResults] = useState([])
  const [localInfo, setLocalInfo] = useState({ localTrip: false, origin: null })
  const [selected, setSelected] = useState(null)
  const [plan, setPlan] = useState(null)
  const [poses, setPoses] = useState([])
  const [relationship, setRelationship] = useState('friends')
  const [exporting, setExporting] = useState(false)
  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')
  const [scrolled, setScrolled] = useState(false)
  const [progress, setProgress] = useState(0)
  const resultsRef = useRef(null)
  const itinRef = useRef(null)
  const inputs = useRef({ days, a, b, relationship })
  useEffect(() => {
    inputs.current = { days, a, b, relationship }
  }, [days, a, b, relationship])

  useEffect(() => {
    meta().then((data) => {
      if (Array.isArray(data?.countries) && data.countries.length) setCountries(data.countries)
      if (data?.rates) setRates(data.rates)
    })
  }, [])

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      setScrolled(window.scrollY > 40)
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Glide to the next section when new content arrives.
  useEffect(() => {
    if (results.length) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [results])
  useEffect(() => {
    if (loading === 'plan') itinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [loading])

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

  const planTrip = useCallback((name) => {
    const cur = inputs.current
    setSelected(name)
    setLoading('plan')
    setPlan(null)
    setPoses([])
    // Pose ideas load alongside the itinerary; they're a bonus, so failures are silent.
    const posesReq = fetchPoses(name, cur.relationship).then((d) => (Array.isArray(d?.poses) ? d.poses : [])).catch(() => [])
    run(async () => {
      const p = await itinerary(name, cur.days, cur.a, cur.b, cur.relationship)
      setPlan(p)
      setPoses(await posesReq)
    })
  }, [])

  const downloadPdf = async () => {
    if (!plan || exporting) return
    setExporting(true)
    try {
      await exportTripPdf({ destination: selected, plan, tripType: plan.tripType, poses, nameA: displayA, nameB: displayB, currency, rates })
    } catch (e) {
      setError('Could not create the PDF: ' + (e?.message || 'unknown error'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="page">
      <div className="progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      <header className={`nav ${scrolled ? 'solid' : ''}`}>
        <div className="nav-in">
          <a href="#top" className="brand">
            <img src="/favicon.jpeg" alt="" className="site-logo" />
            <span>VYBE</span>
          </a>
          <nav className="nav-links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#plan">Plan</a>
            {results.length > 0 && <a href="#results">Destinations</a>}
            {(plan || loading === 'plan') && <a href="#itinerary">Itinerary</a>}
            <a href="#plan" className="nav-pill">Start planning</a>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <section className="hero" id="top">
        <div className="hero-bg" />
        <svg className="blob" viewBox="0 0 1200 560" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,0 H760 C830,0 850,120 960,150 C1060,178 1130,150 1200,128 V0 Z" fill="#05a3ad" opacity=".94" />
        </svg>
        <div className="wordmark" aria-hidden="true">
          VY<span>BE</span>
        </div>
        <div className="hero-inner">
          <span className="hero-eyebrow">Trips for two, matched by vibe</span>
          <h1>Two moods. One move.</h1>
          <p>
            One wants cold mountains, the other wants warm beaches. Drop both of your vibes in and
            we'll find the trip, the plan and the photo spots that make <b>both</b> of you happy.
          </p>
          <div className="hero-cta">
            <a href="#plan" className="btn-solid">Blend our tastes</a>
            <a href="#how" className="btn-ghost">How it works</a>
          </div>
        </div>
        <a href="#how" className="scroll-cue" aria-label="Scroll down">
          <span className="mouse"><i /></span>
          <span>Scroll</span>
        </a>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="sec how">
        <Reveal className="sec-head">
          <span className="kicker">How it works</span>
          <h2>Three steps to a trip you both love</h2>
        </Reveal>
        <div className="steps">
          {STEPS.map(([n, t, d], i) => (
            <Reveal key={n} className="step" delay={i * 120}>
              <span className="step-n">{n}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* PLANNER */}
      <section id="plan" className="sec plan">
        <Wave fill="var(--bg)" />
        <div className="plan-in">
          <Reveal className="sec-head light">
            <span className="kicker">Step 1</span>
            <h2>Who's travelling?</h2>
            <p>Two people, two sets of tastes. Fill in each side and we'll find the middle ground.</p>
          </Reveal>

          <div className="grid2">
            <Reveal>
              <PersonForm name={nameA} onNameChange={setNameA} placeholder="First traveler's name" fallbackBadge="1"
                tone="a" value={a} onChange={setA} currency={currency} countries={countries} rates={rates} />
            </Reveal>
            <Reveal delay={120}>
              <PersonForm name={nameB} onNameChange={setNameB} placeholder="Second traveler's name" fallbackBadge="2"
                tone="b" value={b} onChange={setB} currency={currency} countries={countries} rates={rates} />
            </Reveal>
          </div>

          <Reveal className="rel">
            <span className="rel-label">Who's this trip for?</span>
            <div className="rel-opts" role="radiogroup" aria-label="Relationship">
              {RELATIONSHIPS.map((r) => (
                <button type="button" key={r.id} role="radio" aria-checked={relationship === r.id}
                  className={`rel-opt ${relationship === r.id ? 'on' : ''}`} onClick={() => setRelationship(r.id)}>
                  <b>{r.label}</b>
                  <small>{r.hint}</small>
                </button>
              ))}
            </div>
          </Reveal>

          <Reveal className="actions card">
            <label className="days">Trip length (days)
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
          </Reveal>
          {missingVibes && (
            <p className="note">Pick at least one vibe for both {displayA} and {displayB} to find a blended trip.</p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      </section>

      {/* RESULTS */}
      {results.length > 0 && (
        <section id="results" ref={resultsRef} className="sec results">
          <Reveal className="sec-head">
            <span className="kicker">Step 2</span>
            <h2>
              {localInfo.localTrip
                ? <>Local trips in {localInfo.origin}</>
                : 'Best for both of you'}
            </h2>
            <p>Ranked by the happiness of whoever is <em>less</em> happy, so nobody gets stuck with the leftovers.</p>
          </Reveal>
          <div className="results-grid">
            <div className="dest-list">
              {results.map((d, i) => (
                <Reveal as="article" key={d.name} delay={i * 70} className={`card dest ${selected === d.name ? 'sel' : ''}`}>
                  <div className="dest-head">
                    <div>
                      <span className="rank">{i === 0 ? 'Top pick' : `#${i + 1}`}</span>
                      <h3>{d.name}</h3>
                    </div>
                    <div className="blend"><b>{d.blendScore}</b><small>blend</small></div>
                  </div>
                  <div className="bar"><span className="ba" style={{ width: d.scoreA + '%' }} /><em>{displayA} · {d.scoreA}</em></div>
                  <div className="bar"><span className="bb" style={{ width: d.scoreB + '%' }} /><em>{displayB} · {d.scoreB}</em></div>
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
                  <button onClick={() => planTrip(d.name)} disabled={loading === 'plan'}>
                    {loading === 'plan' && selected === d.name ? 'Planning…' : 'Plan this trip →'}
                  </button>
                </Reveal>
              ))}
            </div>
            <div className="map-col">
              <MapView destinations={results} selected={selected} onSelect={planTrip} />
              <p className="map-hint">Tip: click a pin to plan that trip.</p>
            </div>
          </div>
        </section>
      )}

      {/* ITINERARY */}
      {(loading === 'plan' || plan) && (
        <section id="itinerary" ref={itinRef} className="sec itin" aria-busy={loading === 'plan'}>
          <Wave fill="var(--bg)" />
          <Reveal className="sec-head light">
            <span className="kicker">Step 3</span>
            <h2>{loading === 'plan' ? `Planning your ${days}-day trip to ${selected}…` : `${selected}: ${plan.days.length}-day plan`}</h2>
            {plan?.tripType && loading !== 'plan' && (
              <p><span className="trip-type">{plan.tripType.label}</span> {plan.tripType.blurb}</p>
            )}
          </Reveal>
          {loading === 'plan' && (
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
          )}
          {plan && loading !== 'plan' && (
            <>
              <Reveal className="cost card">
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
                <div className="legend">
                  <span className="item A"><span className="tag">{displayA}</span></span>
                  <span className="item B"><span className="tag">{displayB}</span></span>
                  <span className="item both"><span className="tag">Both</span></span>
                </div>
              </Reveal>
              <div className="days-grid">
                {plan.days.map((d, i) => (
                  <Reveal className="card day" key={d.day} delay={(i % 3) * 90}>
                    <span className="day-n">Day {d.day}</span>
                    {d.items.map((it, j) => (
                      <div key={j} className={`item ${it.forWho}`}>
                        <span className="tag">{whoLabel[it.forWho] || it.forWho}</span> {it.text}
                      </div>
                    ))}
                  </Reveal>
                ))}
              </div>
              {poses.length > 0 && (
                <div className="poses">
                  <Reveal className="sec-head light poses-head">
                    <span className="kicker">Main-character moments</span>
                    <h3>Pose playbook for {selected?.split(',')[0]}</h3>
                    <p>The spots everyone posts from, with a pose to try at each. Tag your travel buddy.</p>
                  </Reveal>
                  <div className="poses-grid">
                    {poses.map((p, i) => (
                      <Reveal as="article" className="pose-card" key={p.spot + i} delay={(i % 2) * 100}>
                        <span className="pose-n">{i + 1}</span>
                        <h4>{p.spot}</h4>
                        <p className="pose-do">{p.pose}</p>
                        {p.tip && <p className="pose-tip">{p.tip}</p>}
                      </Reveal>
                    ))}
                  </div>
                </div>
              )}
              <div className="itin-actions">
                <button className="btn-solid pdf-btn" onClick={downloadPdf} disabled={exporting}>
                  {exporting ? 'Making your PDF…' : '↓ Download trip PDF'}
                </button>
                <a href="#plan" className="btn-ghost again">↑ Tweak &amp; blend again</a>
              </div>
            </>
          )}
        </section>
      )}

      <footer className="footer">
        <Wave fill="var(--teal-deep)" flip />
        <div className="footer-in">
          <div className="brand"><img src="/favicon.jpeg" alt="" className="site-logo" /><span>VYBE</span></div>
          <p>Two moods. One move. Scores: 30% climate · 30% budget · 40% vibe, blended so the less-happy traveler sets the bar.</p>
          <a href="#top" className="btn-ghost">Back to top ↑</a>
        </div>
      </footer>
    </div>
  )
}

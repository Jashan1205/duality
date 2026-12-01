import { ORIGINS, formatMoney } from './options.js'

export const CLIMATES = ['cold', 'temperate', 'warm', 'tropical']
export const VIBES = ['beach', 'mountains', 'city', 'adventure', 'calm']

export default function PersonForm({
  name = '',
  onNameChange,
  placeholder = 'Traveler name',
  fallbackBadge = '1',
  tone,
  value,
  onChange,
  currency = 'USD',
  countries = ORIGINS,
  rates = null,
}) {
  const set = (patch) => onChange({ ...value, ...patch })
  const toggle = (v) =>
    set({ vibes: value.vibes.includes(v) ? value.vibes.filter((x) => x !== v) : [...value.vibes, v] })
  const initial = (name.trim()[0] || fallbackBadge).toUpperCase()

  return (
    <section className={`card person ${tone}`}>
      <div className="person-head">
        <span className="badge">{initial}</span>
        <input
          type="text"
          className="name-input"
          value={name}
          onChange={(e) => onNameChange?.(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={24}
        />
      </div>

      <label>Origin (optional)</label>
      <select className="select" value={value.origin || ''} onChange={(e) => set({ origin: e.target.value })}>
        <option value="">Anywhere (international)</option>
        {countries.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>

      <label>Climate</label>
      <div className="chips">
        {CLIMATES.map((c) => (
          <button type="button" key={c} className={`chip ${value.climate === c ? 'on' : ''}`}
            onClick={() => set({ climate: c })}>{c}</button>
        ))}
      </div>

      <label>Budget: <b>{formatMoney(value.budget, currency, rates)}</b> / day</label>
      <input type="range" min="30" max="300" step="10" value={value.budget}
        onChange={(e) => set({ budget: Number(e.target.value) })} />

      <label>Vibes</label>
      <div className="chips">
        {VIBES.map((v) => (
          <button type="button" key={v} className={`chip ${value.vibes.includes(v) ? 'on' : ''}`}
            onClick={() => toggle(v)}>{v}</button>
        ))}
      </div>
    </section>
  )
}

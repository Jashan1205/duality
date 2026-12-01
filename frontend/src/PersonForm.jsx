export const CLIMATES = ['cold', 'temperate', 'warm', 'tropical']
export const VIBES = ['beach', 'mountains', 'city', 'adventure', 'calm']

export default function PersonForm({ label, tone, value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch })
  const toggle = (v) =>
    set({ vibes: value.vibes.includes(v) ? value.vibes.filter((x) => x !== v) : [...value.vibes, v] })

  return (
    <section className={`card person ${tone}`}>
      <h2><span className="badge">{label}</span> Person {label}</h2>

      <label>Climate</label>
      <div className="chips">
        {CLIMATES.map((c) => (
          <button type="button" key={c} className={`chip ${value.climate === c ? 'on' : ''}`}
            onClick={() => set({ climate: c })}>{c}</button>
        ))}
      </div>

      <label>Budget: <b>${value.budget}</b> / day</label>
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

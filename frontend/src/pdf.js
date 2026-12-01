import { formatMoney } from './options.js'

// VYBE brand palette (matches index.css)
const C = {
  teal: [5, 163, 173],
  tealDark: [6, 124, 133],
  tealDeep: [6, 69, 77],
  bg: [243, 249, 250],
  line: [216, 232, 235],
  text: [11, 42, 48],
  mut: [86, 112, 122],
  a: [79, 70, 229],
  b: [234, 88, 12],
  both: [13, 148, 136],
  pink: [236, 72, 153],
  white: [255, 255, 255],
}
const TAG_COLOR = { A: C.a, B: C.b, both: C.both }

// The built-in PDF fonts only cover Latin-1, so keep the text safe.
const clean = (s) =>
  String(s ?? '')
    .replace(/₹/g, 'Rs ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E -ÿ€]/g, '')
    .trim()

async function bannerDataUrl(w, h) {
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = '/hero-bg.jpg'
    })
    const px = 1400
    const canvas = document.createElement('canvas')
    canvas.width = px
    canvas.height = Math.round((px * h) / w)
    const ctx = canvas.getContext('2d')
    // cover-crop, biased toward the plane + water
    const scale = Math.max(canvas.width / img.width, canvas.height / img.height)
    const dw = img.width * scale
    const dh = img.height * scale
    ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) * 0.25, dw, dh)
    return canvas.toDataURL('image/jpeg', 0.82)
  } catch {
    return null
  }
}

export async function exportTripPdf({ destination, plan, tripType, poses = [], nameA, nameB, currency, rates }) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const H = 297
  const M = 16
  const CW = W - M * 2
  const who = { A: clean(nameA), B: clean(nameB), both: 'Both' }
  const money = (usd) => clean(formatMoney(usd, currency, rates))
  const dest = clean(destination)

  const fill = (c) => doc.setFillColor(...c)
  const stroke = (c) => doc.setDrawColor(...c)
  const ink = (c) => doc.setTextColor(...c)
  const font = (style = 'normal', size = 10) => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
  }
  const opacity = (o) => doc.setGState(new doc.GState({ opacity: o }))

  const paintPage = () => {
    fill(C.bg)
    doc.rect(0, 0, W, H, 'F')
  }
  const footer = () => {
    const n = doc.getNumberOfPages()
    font('bold', 8)
    ink(C.tealDark)
    doc.text('VYBE', M, H - 9)
    font('normal', 8)
    ink(C.mut)
    doc.text('Two moods. One move.', M + 11, H - 9)
    doc.text(`${n}`, W - M, H - 9, { align: 'right' })
  }

  // ---------- Cover header ----------
  paintPage()
  const bh = 74
  const img = await bannerDataUrl(W, bh)
  if (img) doc.addImage(img, 'JPEG', 0, 0, W, bh)
  else {
    fill(C.teal)
    doc.rect(0, 0, W, bh, 'F')
  }
  fill(C.tealDeep)
  opacity(0.45)
  doc.rect(0, 0, W, bh, 'F')
  // teal blob echoing the site hero
  fill(C.teal)
  opacity(0.92)
  doc.ellipse(W - 6, 0, 78, 24, 'F')
  opacity(1)

  font('bold', 40)
  ink(C.white)
  doc.text('VYBE', M, 30)
  font('normal', 11)
  doc.text('Two moods. One move.', M + 1, 38)

  font('bold', 9)
  doc.text('YOUR TRIP PLAN', M + 1, 55)
  font('bold', 24)
  const titleLines = doc.splitTextToSize(dest, CW)
  doc.text(titleLines, M + 1, 64)
  let y = bh + 12

  // Travelers pill row
  font('bold', 9)
  const pill = (text, color, x, yy) => {
    const w = doc.getTextWidth(text) + 8
    fill(color)
    doc.roundedRect(x, yy - 4.4, w, 6.4, 3.2, 3.2, 'F')
    ink(C.white)
    doc.text(text, x + 4, yy)
    return w
  }
  let px = M
  px += pill(who.A || 'Traveler 1', C.a, px, y) + 3
  font('bold', 10)
  ink(C.mut)
  doc.text('+', px, y)
  px += 6
  font('bold', 9)
  px += pill(who.B || 'Traveler 2', C.b, px, y) + 6
  font('normal', 9.5)
  ink(C.mut)
  doc.text(`${plan.days.length}-day ${clean(tripType?.label || 'trip').toLowerCase()}`, px, y)
  y += 10

  // Cost strip
  const cardH = 22
  const half = (CW - 6) / 2
  ;[
    ['PER DAY', money(plan.cost.perDay)],
    ['ESTIMATED TOTAL (PER PERSON)', money(plan.cost.total)],
  ].forEach(([label, val], i) => {
    const x = M + i * (half + 6)
    fill(C.white)
    stroke(C.line)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, y, half, cardH, 4, 4, 'FD')
    font('bold', 7.5)
    ink(C.mut)
    doc.text(label, x + 6, y + 8)
    font('bold', 17)
    ink(C.tealDark)
    doc.text(val, x + 6, y + 17)
  })
  y += cardH + 12

  // ---------- helpers ----------
  const ensure = (h) => {
    if (y + h <= H - 20) return
    footer()
    doc.addPage()
    paintPage()
    fill(C.tealDeep)
    doc.rect(0, 0, W, 12, 'F')
    font('bold', 10)
    ink(C.white)
    doc.text('VYBE', M, 8)
    font('normal', 8.5)
    doc.text(dest, W - M, 8, { align: 'right' })
    y = 24
  }
  const sectionTitle = (kicker, title) => {
    ensure(22)
    font('bold', 8)
    ink(C.tealDark)
    doc.text(kicker.toUpperCase(), M, y)
    font('bold', 17)
    ink(C.text)
    doc.text(title, M, y + 8)
    y += 16
  }

  // ---------- Itinerary ----------
  sectionTitle('Itinerary', 'Day by day')
  plan.days.forEach((d) => {
    // measure first so a day card never splits across pages
    font('normal', 10)
    const items = d.items.map((it) => ({
      tag: it.forWho,
      lines: doc.splitTextToSize(clean(it.text), CW - 18),
    }))
    const h = 14 + items.reduce((s, it) => s + 7 + it.lines.length * 4.7 + 3, 0)
    ensure(h + 6)
    fill(C.white)
    stroke(C.line)
    doc.roundedRect(M, y, CW, h, 4, 4, 'FD')
    font('bold', 8)
    ink(C.tealDark)
    doc.text(`DAY ${d.day}`, M + 6, y + 8)
    let iy = y + 14
    items.forEach((it) => {
      const color = TAG_COLOR[it.tag] || C.both
      const ih = 7 + it.lines.length * 4.7
      fill(color)
      doc.roundedRect(M + 6, iy - 1, 1.2, ih, 0.6, 0.6, 'F')
      font('bold', 6.8)
      const label = (it.tag === 'both' ? 'FOR BOTH' : `FOR ${who[it.tag] || it.tag}`).toUpperCase()
      const tw = doc.getTextWidth(label) + 5
      fill(color)
      doc.roundedRect(M + 10, iy - 0.2, tw, 4.4, 2.2, 2.2, 'F')
      ink(C.white)
      doc.text(label, M + 12.5, iy + 2.9)
      font('normal', 10)
      ink(C.text)
      doc.text(it.lines, M + 10, iy + 8.2)
      iy += ih + 3
    })
    y += h + 5
  })

  // ---------- Photo spots ----------
  if (poses.length) {
    y += 4
    sectionTitle('Main-character moments', 'Pose playbook')
    poses.forEach((p, i) => {
      font('normal', 9.5)
      const poseLines = doc.splitTextToSize(clean(p.pose), CW - 30)
      const tipLines = p.tip ? doc.splitTextToSize(`Tip: ${clean(p.tip)}`, CW - 30) : []
      const h = 16 + poseLines.length * 4.6 + tipLines.length * 4.2 + 4
      ensure(h + 5)
      fill(C.white)
      stroke(C.line)
      doc.roundedRect(M, y, CW, h, 4, 4, 'FD')
      // numbered badge with a pink-to-orange feel
      fill(i % 2 ? C.pink : C.a)
      doc.circle(M + 10, y + 11, 5, 'F')
      font('bold', 10)
      ink(C.white)
      doc.text(String(i + 1), M + 10, y + 12.6, { align: 'center' })
      font('bold', 11)
      ink(C.text)
      doc.text(clean(p.spot), M + 20, y + 10)
      font('normal', 9.5)
      ink(C.text)
      doc.text(poseLines, M + 20, y + 16.5)
      if (tipLines.length) {
        font('normal', 8.8)
        ink(C.mut)
        doc.text(tipLines, M + 20, y + 16.5 + poseLines.length * 4.6 + 1.5)
      }
      y += h + 5
    })
  }

  footer()
  const slug = dest.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  doc.save(`vybe-${slug}-${plan.days.length}-day-plan.pdf`)
}

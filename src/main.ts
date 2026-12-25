import './style.css'
import contrib from './contrib.json'

// Scroll is the timeline. Each scene gets --p, 0..1, for how far through its pin it is; the CSS turns that into transforms,
// and the scenes that need more than CSS (canvas, a replayed sort, a narration line) get p through `on` below.
// Without the .motion class (reduced motion, or no script) every scene sits at its finished frame and nothing here animates.
const root = document.documentElement
const motion = root.classList.contains('motion')
const $$ = <T extends HTMLElement>(q: string, el: ParentNode = document) => [...el.querySelectorAll<T>(q)]
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const pair = (s: string) => s.split(',').map(Number) as [number, number]
const tell = (el: HTMLElement, p: number, lines: [number, string][]) => { el.textContent = lines.find(l => p <= l[0])![1] }

// hands on: a control plays its miniature once in real time; the next scroll takes the timeline back
let playing = 0
const play = (ms: number, f: (t: number) => void) => {
  const id = ++playing, t0 = performance.now()
  if (!motion) return f(1)
  const tick = () => { if (id !== playing) return; const t = clamp((performance.now() - t0) / ms); f(t); if (t < 1) requestAnimationFrame(tick) }
  tick()
}
const live = (text: string) => { $$('#live')[0].textContent = text } // what a control did, for screen readers; the scrubbed captions stay silent

// draws a canvas every frame while it is on screen; without motion, once
type Draw = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void
function onScreen(el: HTMLCanvasElement, draw: Draw) {
  const g = el.getContext('2d')!
  const once = () => {
    const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio)
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h)
    draw(g, w, h, motion ? performance.now() / 1000 : 0)
  }
  if (!motion) { once(); addEventListener('resize', once); return }
  let id = 0
  const loop = () => { once(); id = requestAnimationFrame(loop) }
  new IntersectionObserver(es => { cancelAnimationFrame(id); if (es[es.length - 1].isIntersecting) loop() }).observe(el)
}

// hero: a lattice of small L strokes. It holds still until a ripple crosses it: one every few seconds, one wherever you press, and the strokes near the pointer lean away
{
  const el = $$<HTMLCanvasElement>('.field')[0], hero = $$('.hero')[0], css = getComputedStyle(el), still = css.color, lit = css.getPropertyValue('--paint')
  const CELL = 16, SPEED = 300, WIDTH = 70 // px between strokes, px a second, px from the front of a ripple to its tail
  let ripples: { x: number; y: number; t: number }[] = [], mouse = { x: -999, y: -999 }, next = 0
  const at = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  hero.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mouse = at(e) })
  hero.addEventListener('pointerleave', () => { mouse = { x: -999, y: -999 } })
  hero.addEventListener('pointerdown', e => { ripples.push({ ...at(e), t: performance.now() / 1000 }) })
  onScreen(el, (g, w, h, t) => {
    if (motion && t > next) { if (next) ripples.push({ x: w * Math.random(), y: h * Math.random(), t }); next = t + (next ? 4 : 1.2) }
    ripples = ripples.filter(r => (t - r.t) * SPEED < w + h + WIDTH).slice(-6)
    const cols = Math.floor(w / CELL), rows = Math.floor(h / CELL)
    g.lineWidth = 1.25
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i + .5) * CELL, y = (j + .5) * CELL
      let push = 0
      for (const r of ripples) { const d = Math.abs(Math.hypot(x - r.x, y - r.y) - (t - r.t) * SPEED); if (d < WIDTH) push += .5 + .5 * Math.cos(d / WIDTH * Math.PI) }
      const near = clamp(1 - Math.hypot(x - mouse.x, y - mouse.y) / 110)
      push = Math.min(1, push + near)
      const a = push * Math.PI, c = Math.cos(a) * 3, s = Math.sin(a) * 3
      g.globalAlpha = Math.max(.15 + .75 * i / cols, push)
      g.strokeStyle = push > .15 ? lit : still
      g.beginPath(); g.moveTo(x - c + s, y - s - c); g.lineTo(x - c - s, y - s + c); g.lineTo(x + c - s, y + s + c); g.stroke()
    }
  })
}

// github: one calendar a year, each on a face of a drum; yr is the face in front, and may sit between two years while it turns
const data = contrib.years as Record<string, { total: number; weeks: number[][] }>, years = Object.keys(data), last = years.length - 1
const total = $$('#total')[0], totalUnit = $$('#total-unit')[0], drum = $$('.drum')[0]
drum.style.cssText = `--a:${360 / years.length}deg;--z:${.5 / Math.tan(Math.PI / years.length)}`
drum.append(...years.map((y, f) => {
  const face = document.createElement('div')
  face.className = 'cal'; face.style.setProperty('--f', String(f))
  face.append(...data[y].weeks.map(week => {
    const col = document.createElement('div')
    for (const c of week) { const d = document.createElement('i'); d.dataset.v = String(c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 10 ? 3 : 4); col.append(d) }
    return col
  }))
  return face
}))
function showYear(yr: number) {
  const a = Math.floor(yr), b = Math.min(a + 1, last), i = Math.round(yr)
  drum.style.setProperty('--yr', yr.toFixed(3))
  total.textContent = fmt(data[years[a]].total + (data[years[b]].total - data[years[a]].total) * (yr - a))
  totalUnit.textContent = `contributions in ${years[i]}`
  yearBtns.forEach((btn, k) => btn.setAttribute('aria-pressed', String(k === i)))
}
const YEAR_A = .06, YEAR_B = .94 // the stretch of the pin the drum turns over
const yearBtns = years.map((y, i) => {
  const btn = document.createElement('button')
  btn.className = 'btn btn--quiet'; btn.type = 'button'; btn.textContent = y
  btn.onclick = () => {
    if (!motion) return showYear(i)
    const track = $$('#github .track')[0]
    scrollTo({ top: track.getBoundingClientRect().top + scrollY + (YEAR_A + i / last * (YEAR_B - YEAR_A)) * (track.offsetHeight - innerHeight), behavior: 'smooth' })
  }
  return btn
})
$$('.years')[0].append(...yearBtns)

// the point clouds: a rack and a flower, each n points, deterministic so every visit draws the same shape
const N = 1400
const rnd = (i: number, k = 1) => { const x = Math.sin(i * 12.9898 * k + 78.233) * 43758.5453; return x - Math.floor(x) }
const shape = (f: (i: number) => number[]) => Array.from({ length: N }, (_, i) => f(i))
// one renderer for every cloud: n points from at(i), turned by a about the vertical, tipped by tilt, fitted to ex units across
function paint(el: HTMLCanvasElement, n: number, at: (i: number) => number[], a: number, tilt = 0, ex = 1.6) {
  const g = el.getContext('2d')!, w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio)
  el.width = w * dpr; el.height = h * dpr
  g.scale(dpr, dpr)
  g.fillStyle = getComputedStyle(el).color
  const c = Math.cos(a), s = Math.sin(a), ct = Math.cos(tilt), st = Math.sin(tilt), sc = Math.min(w / (2 * ex), h / 2.1)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at(i), z1 = z * c - x * s, Y = y * ct - z1 * st, Z = z1 * ct + y * st, d = 2.4 + Z * 1.2
    g.globalAlpha = .55 + .45 * clamp((Z + 1) / 2)
    g.fillRect(w / 2 + (x * c + z * s) * sc, h / 2 - Y * sc, d, d)
  }
}
// the clouds under the homelab and benthicbloom, turning as they pass through the viewport
const minis: Record<string, number[][]> = {
  rack: shape(i => { const u = rnd(i) * 4, s = u % 1 * 2 - 1, y = Math.round(rnd(i, 2) * 8) / 4 - 1; return u < 1 ? [s * .55, y, .35] : u < 2 ? [.55, y, s * .35] : u < 3 ? [s * .55, y, -.35] : [-.55, y, s * .35] }),
  bloom: shape(i => { const a = rnd(i) * Math.PI * 2, r = Math.sqrt(rnd(i, 2)), m = .5 + .5 * Math.abs(Math.cos(2.5 * a)); return [r * m * Math.cos(a), .7 * r * r - .35, r * m * Math.sin(a)] }),
}
const spin = () => $$<HTMLCanvasElement>('.mini').forEach(el => {
  const r = el.getBoundingClientRect(), pts = minis[el.dataset.shape!]
  if (r.bottom > 0 && r.top < innerHeight) paint(el, N, i => pts[i], motion ? r.top / innerHeight * 3 : .7, .5, 1.15)
})
spin()
if (motion) addEventListener('scroll', spin, { passive: true })
addEventListener('resize', spin)

// the drawing in the contact section: a river coming down between conifers, set in characters. t is seconds: the water runs, the trees sway
const art = $$('.ascii pre')[0], COLS = 88, ROWS = 40, HZ = 11
const mid = (y: number) => COLS / 2 + Math.sin(y * .21 + 1.3) * (3 + (y - HZ) * .32) // where the river runs on row y
const wide = (y: number) => 3 + (y - HZ) * .95 // and how wide: it opens toward the viewer
const trees = Array.from({ length: 18 }, (_, i) => {
  const d = rnd(i, 11), by = Math.round(HZ + 3 + d * (ROWS - 3 - HZ - 3)), h = Math.round(3 + d * 10)
  return { by, h, x: mid(by) + (i % 2 ? 1 : -1) * (wide(by) / 2 + 2 + h * .5 + rnd(i, 13) * (5 + 20 * d)) }
}).sort((a, b) => a.by - b.by) // far ones first, so near ones are drawn over them
function river(t: number) {
  const g: string[][] = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x): string => {
    if (y < HZ) { const hill = HZ - 2 - 2.5 * Math.abs(Math.sin(x * .07 + 2)) - 1.2 * Math.sin(x * .19); return y >= hill && y - hill < 1 ? '_' : ' ' }
    const dx = Math.abs(x - mid(y)), w = wide(y) / 2
    if (dx > w + 1) return rnd(x * 131 + y * 977, 17) > .9 ? (rnd(x + y * 7, 19) > .5 ? ',' : '.') : ' '
    if (dx > w) return ';'
    const f = Math.sin(Math.log(y - HZ + 1) * 9 - t * 4 + Math.sin(x * .45 + y * .2) * 1.6)
    return f > .45 ? '~' : f > -.3 ? '=' : '-'
  }))
  const put = (x: number, y: number, ch: string) => { if (y >= 0 && y < ROWS && x >= 0 && x < COLS) g[y][x] = ch }
  for (const tr of trees) {
    for (let k = 0; k < tr.h; k++) {
      const half = Math.round(k * .5), x0 = Math.round(tr.x + Math.sin(t * 1.4 + tr.x) * (1 - k / tr.h) * tr.h * .14)
      for (let d = -half; d <= half; d++) put(x0 + d, tr.by - tr.h + k, k === 0 ? '^' : d === -half ? '/' : d === half ? '\\' : rnd(k * 31 + d * 17 + tr.by, 23) > .35 ? '#' : '*')
    }
    put(Math.round(tr.x), tr.by, '|'); if (tr.h > 8) put(Math.round(tr.x), tr.by + 1, '|')
  }
  art.textContent = g.map(r => r.join('')).join('\n')
}
river(0)
if (motion) { // the water only runs while the drawing is on screen
  let id = 0
  new IntersectionObserver(es => { clearInterval(id); if (es[0].isIntersecting) id = setInterval(() => river(performance.now() / 1000), 90) }).observe(art)
}

// valgo: an insertion sort that runs once and records every step; p then replays the record, forwards or back
const sorter = $$('.sort')[0], say = $$('#say')[0]
type Step = { a: number[]; hot: number[]; say: string }
sorter.append(...Array.from({ length: 24 }, () => document.createElement('i')))
const bars = $$('i', sorter)
function record(name: string, a: number[]) {
  const steps: Step[] = [], snap = (hot: number[], line: string) => steps.push({ a: [...a], hot, say: line })
  const swap = (i: number, j: number, line: string) => { [a[i], a[j]] = [a[j], a[i]]; snap([i, j], line) }
  if (name === 'quick') {
    const part = (lo: number, hi: number) => {
      if (lo >= hi) return
      let k = lo
      for (let j = lo; j < hi; j++) { snap([j, hi], `Comparing ${a[j]} with the pivot, ${a[hi]}.`); if (a[j] < a[hi]) { if (j !== k) swap(k, j, `${a[j]} is below the pivot, so it moves left.`); k++ } }
      if (k !== hi) swap(k, hi, `The pivot, ${a[hi]}, drops into its place.`)
      part(lo, k - 1); part(k + 1, hi)
    }
    part(0, a.length - 1)
  } else for (let i = 1; i < a.length; i++) for (let j = i; j > 0; j--) {
    snap([j - 1, j], `Comparing ${a[j - 1]} and ${a[j]}.`)
    if (a[j - 1] <= a[j]) break
    swap(j - 1, j, `${a[j - 1]} is larger, so they swap.`)
  }
  snap([], `${name === 'quick' ? 'Quicksort' : 'Insertion sort'}: ${a.length} values in ${steps.length} recorded steps.`)
  return steps
}
let steps = record('insertion', bars.map((_, i) => (i * 7 + 3) % bars.length + 1))
const shuffled = () => { const a = bars.map((_, i) => i + 1); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
let order = shuffled() // both buttons sort the same shuffle, so their step counts compare
const tried = new Set<string>()
$$('[data-sort]').forEach(btn => { btn.onclick = () => {
  const name = btn.dataset.sort!
  if (tried.has(name)) { order = shuffled(); tried.clear() }
  tried.add(name)
  steps = record(name, [...order])
  live(steps[steps.length - 1].say)
  play(steps.length * 22, t => sort(.05 + t * .85))
} })
function sort(p: number) {
  const s = steps[Math.round(seg(p, .05, .9) * (steps.length - 1))]
  bars.forEach((b, i) => { b.style.transform = `scaleY(${s.a[i] / bars.length})`; b.classList.toggle('hot', s.hot.includes(i)) })
  say.textContent = s.say
}

// skills: every tile gets its turn, and a corner of its own to fly in from
$$('.mosaic .tile').forEach((el, i) => { el.style.cssText += `--i:${i};--dx:${(rnd(i, 5) - .5) * 90}vw;--dy:${(rnd(i, 7) - .5) * 90}vh;--rot:${(rnd(i, 9) - .5) * 180}deg` })

// skills: the buttons light one kind of tile; on a phone the tiles are too small for their detail, so a tap sets it under the mosaic
$$('.key button').forEach(btn => { btn.onclick = () => {
  const on = btn.getAttribute('aria-pressed') !== 'true'
  $$('.key button').forEach(b => b.setAttribute('aria-pressed', String(on && b === btn)))
  if (on) $$('.mosaic')[0].dataset.show = btn.dataset.k; else delete $$('.mosaic')[0].dataset.show
} })
{
  const small = matchMedia('(max-width: 64rem), (max-height: 46rem)'), tiles = $$('.mosaic .tile'), out = $$('#skill-say')[0]
  const reach = () => tiles.forEach(el => { if (small.matches) el.tabIndex = 0; else el.removeAttribute('tabindex') })
  reach(); small.addEventListener('change', reach)
  const pick = (e: Event) => {
    const el = (e.target as Element).closest<HTMLElement>('.tile')
    if (!el || !small.matches) return
    tiles.forEach(x => x.classList.toggle('is-on', x === el))
    out.textContent = `${el.querySelector('b')!.textContent}: ${el.querySelector('small')!.textContent}.`
  }
  $$('.mosaic')[0].addEventListener('click', pick); $$('.mosaic')[0].addEventListener('focusin', pick)
}

// labs: the marker walks the index; the card on the right is rebuilt as text for the piece under it (the list itself stays the readable copy)
const benchItems = $$('#labs .works li'), benchNote = $$('.bench__note')[0]
let benchI = -1
function bench(p: number) {
  const i = Math.min(benchItems.length - 1, Math.floor(p * benchItems.length))
  if (i === benchI) return
  benchItems[benchI]?.classList.remove('is-on')
  benchItems[benchI = i].classList.add('is-on')
  const li = benchItems[i], card = document.createElement('div')
  const span = (cls: string, text: string) => { const el = document.createElement('span'); el.className = cls; el.textContent = text; return el }
  const h3 = li.querySelector('h3')!, links = [...h3.querySelectorAll('a')], ttl = document.createElement('span')
  ttl.className = 'ttl'
  if (links.length === 1) { const a = links[0].cloneNode(true) as HTMLAnchorElement; ttl.append(a) }
  else ttl.textContent = h3.textContent!.trim()
  card.append(span('num', String(i + 1).padStart(2, '0')), ttl, li.querySelector('p')!.cloneNode(true))
  benchNote.replaceChildren(card)
  if (motion) card.animate([{ opacity: 0, translate: '0 1.5rem' }, { opacity: 1, translate: '0 0' }], { duration: 450, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
}

// ainulindale: the similar-artist graph, one ring per step out from your artists; the slower mixes reach the outer rings.
// Each new artist hangs off the nearest one a ring in; about a third are already known and fade when the mix drops them
const NS = 'http://www.w3.org/2000/svg', graph = $$('.graph')[0]
const svg = (tag: string, at: Record<string, string | number>, to: Element) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); to.append(e); return e }
svg('circle', { r: 16, class: 'node' }, graph)
svg('text', { y: 40 }, graph).textContent = 'your artists'
let inner = [{ x: 0, y: 0, a: 0 }]
;[[90, 7, '1 step: daily'], [165, 13, '2 steps: weekly'], [240, 21, '3 steps: monthly']].forEach(([r, n, label], k) => {
  const g = svg('g', { class: 'ring', style: `--k:${k}` }, graph), R = r as number, ring = []
  svg('circle', { r: R, class: 'guide' }, g)
  svg('text', { y: -R + 6 }, g).textContent = label as string
  for (let i = 0; i < (n as number); i++) {
    const a = -Math.PI / 2 + .45 + (i + .2 + rnd(i, k + 20) * .6) / (n as number) * (Math.PI * 2 - .9), rr = R + (rnd(i, k + 40) - .5) * 18
    const pt = { x: Math.cos(a) * rr, y: Math.sin(a) * rr, a }, up = inner.reduce((m, q) => Math.abs(q.a - a) < Math.abs(m.a - a) ? q : m)
    g.prepend(svg('line', { x1: up.x, y1: up.y, x2: pt.x, y2: pt.y }, g))
    svg('circle', { cx: pt.x, cy: pt.y, r: 8 - k, class: rnd(i, k + 30) < .35 ? 'node known' : 'node' }, g)
    ring.push(pt)
  }
  inner = ring
})

// wrapped: the whole look is read out of the seed's own digits, so a seed always gives the same slide. The scroll runs five of them; the button rolls more
const slide = $$('.slide')[0], seedSay = $$('#seed-say')[0]
const paints = [['infrared', 'infrared'], ['tigereye', 'tiger eye'], ['paper', 'washi'], ['structural', 'structural'], ['nori', 'nori']]
const seeds = ['1e00', '4a93', '7c44', 'aa53', 'd844']
let seedNow = ''
function dress(id: string) {
  if (id === seedNow) return
  seedNow = id
  const n = parseInt(id, 16), [field, name] = paints[n % 5], italic = (n >> 4) % 2, fx = ['solid', 'outline', 'echo'][(n >> 9) % 3]
  slide.className = `slide f-${field}`; slide.dataset.fx = fx; slide.style.cssText = `--fs:${italic ? 'italic' : 'normal'};--al:${['start', 'center', 'end'][(n >> 6) % 3]}`
  seedSay.textContent = `Seed ${id}: ${name}, ${italic ? 'italic' : 'roman'}, ${fx} figures.`
}
const seed = (p: number) => dress(seeds[Math.min(seeds.length - 1, Math.floor(seg(p, .05, .95) * seeds.length))])
$$('#roll')[0].onclick = () => {
  let id: string
  do id = Math.floor(Math.random() * 65536).toString(16).padStart(4, '0'); while (parseInt(id, 16) % 5 === parseInt(seedNow, 16) % 5) // always a new paint
  dress(id); live(seedSay.textContent!)
  if (motion) $$('.slide__v')[0].animate([{ opacity: 0, translate: '0 .25em' }, { opacity: 1, translate: '0 0' }], { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
}

// nargothrond: a dot rides each route on the plan. The request reaches its container; the bulb meets the VLAN boundary and turns back.
// The plan is drawn twice, wide and upright, and the CSS shows one; both are kept in step so a rotated phone is right at once
const plans = $$('.plan').map(el => ({ paths: [...el.querySelectorAll<SVGPathElement>('.route')], dots: [...el.querySelectorAll('.dot')], apps: $$('.app', el), vlan: $$('.vlan', el)[0] }))
const ride = (dot: Element, path: SVGPathElement, t: number) => { const q = path.getPointAtLength(t * path.getTotalLength()); dot.setAttribute('cx', String(q.x)); dot.setAttribute('cy', String(q.y)) }
const tripSay = $$('#trip-say')[0]
let target = ''
function aim(app: string) {
  if (app === target) return
  target = app
  for (const pl of plans) pl.paths[0].setAttribute('d', pl.apps.find(a => a.dataset.app === app)!.dataset.d!)
}
function draw(t: number, u: number) { // t: the request's trip, u: the bulb's
  for (const pl of plans) {
    ride(pl.dots[0], pl.paths[0], t); ride(pl.dots[1], pl.paths[1], Math.min(u, 1 - u) * 2)
    pl.apps.forEach(a => a.classList.toggle('hit', t > .98 && a.dataset.app === target)); pl.vlan.classList.toggle('hit', u >= .5)
  }
}
function trip(p: number) {
  aim('Immich'); draw(seg(p, .06, .54), seg(p, .6, .96))
  tell(tripSay, p, [[.1, 'A phone outside the house asks for a photo backup.'], [.24, 'The request enters the Cloudflare or Pangolin tunnel.'], [.4, 'Traefik reads the hostname and picks the container.'], [.6, 'Immich answers. The router never opened a port.'], [.78, 'A compromised smart bulb tries for the photos and passwords.'], [1, 'The VLAN boundary stops it.']])
}
$$('[data-send]').forEach(btn => { btn.onclick = () => {
  const app = btn.dataset.send!
  if (app) aim(app)
  live(app ? `${app} answers. The router never opened a port.` : 'The VLAN boundary stops the bulb.')
  play(app ? 1800 : 1400, t => {
    if (app) { draw(t, 0); tell(tripSay, t, [[.4, 'Into the tunnel, past a router with nothing open.'], [.98, `Traefik reads the hostname and picks ${app}.`], [1, `${app} answers. The router never opened a port.`]]) }
    else { draw(0, t); tell(tripSay, t, [[.5, 'The bulb tries for the photos and passwords.'], [1, 'The VLAN boundary stops it.']]) }
  })
} })

// ports: knock on any of them
const SERVICES: Record<number, string> = { 21: 'FTP', 22: 'SSH', 25: 'SMTP', 53: 'DNS', 80: 'HTTP', 443: 'HTTPS', 445: 'SMB', 3306: 'MySQL', 3389: 'RDP', 5432: 'PostgreSQL', 8080: 'HTTP', 32400: 'Plex' }
$$<HTMLFormElement>('.knock')[0].onsubmit = e => {
  e.preventDefault()
  const n = $$<HTMLInputElement>('#port')[0].valueAsNumber
  $$('.knock .caption')[0].textContent = `Port ${n}${SERVICES[n] ? `, ${SERVICES[n]}` : ''}: no answer.`
  if (motion) $$('.odo')[0].animate([{ translate: '0' }, { translate: '-.03em' }, { translate: '.02em' }, { translate: '0' }], { duration: 220 })
}

// watts: 68 W less, every hour of the year, at your own price of power
$$<HTMLInputElement>('#kwh')[0].oninput = e => {
  const chf = (e.target as HTMLInputElement).valueAsNumber / 100
  $$('.price output')[0].textContent = `At CHF ${chf.toFixed(2)} a kWh, 68 watts less saves about CHF ${Math.round((85 - 17) * 8.76 * chf)} a year.`
}

// contact: copy the address
$$('#copy')[0].onclick = async e => {
  const btn = e.currentTarget as HTMLElement
  const ok = await navigator.clipboard.writeText($$('.mail')[0].textContent!).then(() => true, () => false)
  btn.textContent = ok ? 'Copied' : 'Could not copy; select it above'
  live(btn.textContent)
  setTimeout(() => { btn.textContent = 'Copy the address' }, 2500)
}

// benthicbloom: two wallpapers that really move, a tide and a bloom
const walls: Record<string, Draw> = {
  tide: (g, w, h, t) => {
    g.fillStyle = '#004F46'; g.fillRect(0, 0, w, h); g.strokeStyle = '#EBD3A2'; g.lineWidth = 1.5
    for (let r = 0; r < 16; r++) {
      const y0 = h * (.22 + r * .055), amp = h * (.02 + r * .004)
      g.beginPath()
      for (let x = -4; x <= w + 8; x += 8) { const u = x / Math.max(w, 600) * 6; g.lineTo(x, y0 - amp * (Math.sin(u * 1.7 + r * .9 + t * .7) + Math.sin(u * 3.1 - r * 1.3 - t * .5)) * (.4 + .6 * Math.sin(x / w * Math.PI))) }
      g.stroke(); g.lineTo(w + 8, h + 8); g.lineTo(-4, h + 8); g.fill() // each ridge hides the ones behind it
    }
  },
  bloom: (g, w, h, t) => {
    g.fillStyle = '#1C4286'; g.fillRect(0, 0, w, h); g.fillStyle = '#F5ECC2'
    const R = Math.min(w, h) * .42
    for (let i = 0; i < 700; i++) {
      const u = Math.sqrt(i / 700), a = i * 2.39996 + t * .12, r = R * u * (1 + .07 * Math.sin(t * .9 - u * 7)), d = 1 + 3.2 * u
      g.beginPath(); g.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, d, 0, 7); g.fill()
    }
  },
}
$$<HTMLCanvasElement>('[data-wall]').forEach(el => onScreen(el, walls[el.dataset.wall!]))

// the index: built from the headings, so it cannot fall out of step with the page
const index = $$<HTMLDialogElement>('#index')[0]
const entries = $$('main > section[id]').filter(s => s.id !== 'top').map(s => {
  const [of, ...title] = [...s.querySelector('h2')!.childNodes].map(n => n.textContent!.trim()).filter(Boolean)
  const li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), small = document.createElement('small')
  a.href = `#${s.id}`; b.textContent = of; small.textContent = title.join(' '); a.append(b, ' ', small); li.append(a)
  a.onclick = () => index.close()
  $$('ol', index)[0].append(li)
  return { s, a }
})
$$('#index-open')[0].onclick = () => {
  const here = entries.filter(x => x.s.getBoundingClientRect().top <= innerHeight / 2).pop()
  entries.forEach(x => { if (x === here) x.a.setAttribute('aria-current', 'location'); else x.a.removeAttribute('aria-current') })
  index.showModal()
}

// what each scene does with its p
const bbSay = $$('#bb-say')[0], ainuSay = $$('#ainu-say')[0]
const on: Record<string, (p: number) => void> = {
  ainulindale: p => tell(ainuSay, p, [[.24, 'Seeds: the artists in your own ListenBrainz stats.'], [.48, 'Daily mix: one step out, the hits. 15 tracks.'], [.72, 'Weekly: up to two steps, 30 tracks and a whole album.'], [.86, 'Monthly: up to three steps out, deep cuts. 40 tracks.'], [1, 'Anyone you already play or own is dropped. The rest is fetched in lossless.']]),
  wrapped: seed,
  valgo: sort,
  benthic: p => tell(bbSay, p, [[.38, 'Crossfade to the next wallpaper.'], [.74, 'Pixel shifting: a slow drift, exaggerated here.'], [1, 'Idle dimming: the background fades until you are back.']]),
  nargothrond: trip,
  labs: bench,
  github: p => { const x = seg(p, YEAR_A, YEAR_B) * last, k = Math.floor(x), f = seg(x - k, .25, .75); showYear(Math.min(last, k + f * f * (3 - 2 * f))) }, // each year rests a moment, then the drum turns on
}
Object.values(on).forEach(f => f(1)) // the finished frame, which is all there is without motion

if (motion) {
  // odometer wheels: 6 becomes a strip 6 5 4 3 2 1 0 that the CSS rolls
  $$('.d[data-from]').forEach((d, i) => {
    const n = +d.dataset.from!
    d.style.setProperty('--n', String(n)); d.style.setProperty('--i', String(i))
    d.innerHTML = `<span>${Array.from({ length: n + 1 }, (_, k) => `<b>${n - k}</b>`).join('')}</span>`
  })

  const fields = $$('main > section').map(el => ({ el, field: [...el.classList].filter(c => /^(f-|p-|night$)/.test(c)).join(' ') }))
  const nav = $$('.nav')[0], tint = document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!
  const scenes = $$('.hero, .track, .contact').map(box => ({ box, host: box.closest<HTMLElement>('section')!, p: -1, e: '', enter: box.classList.contains('contact'),
    counts: $$('[data-count]', box).map(el => ({ el, v: pair(el.dataset.count!), r: pair(el.dataset.range!) })),
  }))

  let queued = false
  function frame() {
    queued = false
    const vh = innerHeight
    let moving = false
    for (const s of scenes) {
      const r = s.box.getBoundingClientRect(), span = r.height - vh
      if (!s.enter) { const e = clamp(1 - r.top / vh).toFixed(3); if (e !== s.e) s.host.style.setProperty('--e', s.e = e) } // 0..1 as the scene comes up into view
      const to = s.enter ? clamp(1 - r.top / vh) : s.host.classList.contains('hero') ? clamp(-r.top / vh) : span > 50 ? clamp(-r.top / span) : clamp(1 - r.top / vh) // a scene that is not pinned (phones, low windows) plays as it comes up
      const p = s.p < 0 || Math.abs(to - s.p) < .0005 ? to : s.p + (to - s.p) * .22 // a little glide, so a mouse wheel does not step
      if (p === s.p) continue
      if (p !== to) moving = true
      s.p = p; playing++ // the scroll has the timeline again
      s.host.style.setProperty('--p', p.toFixed(4))
      for (const c of s.counts) c.el.textContent = fmt(c.v[0] + (c.v[1] - c.v[0]) * seg(p, c.r[0], c.r[1]))
      on[s.host.id]?.(p)
    }
    const under = fields.find(f => { const r = f.el.getBoundingClientRect(); return r.top <= 36 && r.bottom > 36 })
    if (under && nav.className !== `nav ${under.field}`) { nav.className = `nav ${under.field}`; tint.content = getComputedStyle(under.el).getPropertyValue('--bg').trim() } // the nav takes the scene's field and paint
    root.style.setProperty('--scroll', (scrollY / Math.max(1, root.scrollHeight - vh)).toFixed(4))
    if (moving) kick()
  }
  const kick = () => { if (!queued) { queued = true; requestAnimationFrame(frame) } }
  addEventListener('scroll', kick, { passive: true })
  addEventListener('resize', kick)
  frame()

  // latency: both bars fill in real time, 747 ms against 66
  let raceId = 0
  const race = () => {
    const id = ++raceId
    $$('.lane').forEach(lane => {
      const ms = +lane.dataset.ms!, out = $$('[data-out]', lane)[0], bar = $$('i', lane)[0], t0 = performance.now()
      bar.getAnimations().forEach(a => a.cancel())
      bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, easing: 'linear' })
      const tick = (now: number) => { if (id !== raceId) return; const e = Math.min(ms, now - t0); out.textContent = fmt(e); if (e < ms) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })
  }
  $$('#rerun')[0].addEventListener('click', race)
  const seen = new IntersectionObserver(es => { if (es[0].isIntersecting) { race(); seen.disconnect() } }, { threshold: .9 })
  seen.observe($$('.race')[0])

}

// download counts come from the worker's /downloads; without it (vite dev) the counts stay hidden
fetch('/downloads').then(r => r.json()).then((n: Record<string, number | null>) => {
  for (const el of $$('[data-dl]')) {
    const v = n[el.dataset.dl!]
    if (v) { el.textContent = `${v.toLocaleString('en')} downloads`; el.hidden = false }
  }
}).catch(() => {})

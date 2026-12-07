import { useEffect, useRef } from 'react'
import { LEGACY_THEME } from '@/lib/chatWallpapers'

const rand = (a, b) => Math.random() * (b - a) + a
const TAU = Math.PI * 2

function stars(w, h, n, tw = true) {
  return Array.from({ length: n }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(0.4, 1.4), p: rand(0, TAU), s: rand(0.4, 1.4) }))
}
function drawStars(ctx, list, t, dpr, alpha = 0.9) {
  list.forEach(s => {
    ctx.globalAlpha = alpha * (0.45 + 0.55 * Math.sin(t * 0.0015 * s.s + s.p))
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * dpr, 0, TAU); ctx.fill()
  })
  ctx.globalAlpha = 1
}
function vGrad(ctx, h, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  stops.forEach(([o, c]) => g.addColorStop(o, c))
  return g
}
function blob(ctx, x, y, r, color, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0))
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill()
}

// Each wallpaper: init(w,h,dpr) -> state, frame(ctx,w,h,t,state,dpr)
const SCENES = {
  bubbles: {
    init: (w, h, d) => ({ list: Array.from({ length: 22 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(4, 16) * d, v: rand(0.25, 0.8) * d, o: rand(0, TAU) })) }),
    frame(ctx, w, h, t, st, d) {
      ctx.clearRect(0, 0, w, h)
      st.list.forEach(b => {
        b.y -= b.v; if (b.y < -b.r) { b.y = h + b.r; b.x = rand(0, w) }
        const x = b.x + Math.sin(t * 0.0012 + b.o) * 12 * d
        ctx.fillStyle = 'rgba(255,107,53,0.14)'; ctx.strokeStyle = 'rgba(255,140,90,0.35)'; ctx.lineWidth = d
        ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke()
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.2, 0, TAU); ctx.fill()
      })
    },
  },
  drift: {
    init: (w, h, d) => ({ list: Array.from({ length: 30 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 2.6) * d, v: rand(0.1, 0.35) * d, o: rand(0, TAU) })) }),
    frame(ctx, w, h, t, st) {
      ctx.clearRect(0, 0, w, h)
      st.list.forEach(p => {
        p.y -= p.v; if (p.y < -5) { p.y = h + 5; p.x = rand(0, w) }
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 0.002 + p.o)
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x + Math.sin(t * 0.0008 + p.o) * 10, p.y, p.r, 0, TAU); ctx.fill()
      }); ctx.globalAlpha = 1
    },
  },
  aurora: {
    init: (w, h) => ({ st: stars(w, h * 0.7, 50) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#030d1a'], [1, '#0a1f2e']]); ctx.fillRect(0, 0, w, h)
      drawStars(ctx, st.st, t, d, 0.7)
      const bands = [['0,255,170', 0.18, 0.00045, 0], ['80,140,255', 0.16, 0.0006, 2], ['180,90,255', 0.13, 0.0004, 4]]
      bands.forEach(([rgb, a, sp, ph], bi) => {
        for (let x = 0; x < w; x += 5 * d) {
          const wave = Math.sin(x * 0.004 + t * sp + ph) * 0.5 + Math.sin(x * 0.009 - t * sp * 1.4 + ph) * 0.5
          const top = h * (0.12 + bi * 0.06) + wave * h * 0.09
          const len = h * (0.28 + 0.1 * Math.sin(x * 0.006 + t * sp * 2 + ph))
          const g = ctx.createLinearGradient(0, top, 0, top + len)
          g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.25, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`)
          ctx.fillStyle = g; ctx.fillRect(x, top, 5 * d, len)
        }
      })
    },
  },
  nebula: {
    init: (w, h) => ({ st: stars(w, h, 70) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = '#07061a'; ctx.fillRect(0, 0, w, h)
      const c = [['rgba(124,58,237,A)', 0.0002, 0], ['rgba(236,72,153,A)', 0.00026, 2], ['rgba(59,130,246,A)', 0.00018, 4], ['rgba(168,85,247,A)', 0.00023, 6]]
      c.forEach(([col, sp, ph], i) => blob(ctx, w * (0.5 + 0.38 * Math.sin(t * sp + ph)), h * (0.5 + 0.34 * Math.cos(t * sp * 1.3 + ph + i)), Math.max(w, h) * 0.55, col, 0.34))
      drawStars(ctx, st.st, t, d)
    },
  },
  lavaLamp: {
    init: (w, h) => ({ list: Array.from({ length: 7 }, (_, i) => ({ x: rand(0.15, 0.85), p: rand(0, TAU), s: rand(0.00008, 0.00016), r: rand(0.14, 0.24), c: i % 2 ? 'rgba(251,113,60,A)' : 'rgba(244,63,94,A)' })) }),
    frame(ctx, w, h, t, st) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#1a0b12'], [1, '#2b0f12']]); ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      st.list.forEach(b => {
        const y = h * (0.5 - 0.55 * Math.cos(t * b.s + b.p))
        const x = w * (b.x + 0.06 * Math.sin(t * b.s * 3 + b.p))
        blob(ctx, x, y, Math.max(w, h) * b.r, b.c, 0.5)
      })
      ctx.globalCompositeOperation = 'source-over'
    },
  },
  ocean: {
    init: (w, h, d) => ({ rays: Array.from({ length: 5 }, () => ({ x: rand(0, 1), w: rand(0.06, 0.14), p: rand(0, TAU) })), bub: Array.from({ length: 14 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1.5, 4) * d, v: rand(0.3, 0.9) * d })) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#062033'], [0.6, '#0a4a7a'], [1, '#0e7aa8']]); ctx.fillRect(0, 0, w, h)
      st.rays.forEach(r => {
        ctx.fillStyle = `rgba(180,230,255,${0.04 + 0.03 * Math.sin(t * 0.0008 + r.p)})`
        const x = w * r.x + Math.sin(t * 0.0004 + r.p) * 30 * d
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w * r.w, 0); ctx.lineTo(x + w * r.w * 2.2, h); ctx.lineTo(x + w * r.w * 0.8, h); ctx.fill()
      })
      st.bub.forEach(b => { b.y -= b.v; if (b.y < -5) { b.y = h + 5; b.x = rand(0, w) }; ctx.strokeStyle = 'rgba(200,240,255,0.35)'; ctx.lineWidth = d; ctx.beginPath(); ctx.arc(b.x + Math.sin(t * 0.002 + b.r) * 6 * d, b.y, b.r, 0, TAU); ctx.stroke() })
      for (let i = 0; i < 4; i++) {
        const base = h * (0.62 + i * 0.1), amp = (10 + i * 5) * d
        ctx.beginPath(); ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 8 * d) ctx.lineTo(x, base + Math.sin(x * 0.006 / (1 + i * 0.2) + t * 0.0009 * (1 + i * 0.35) + i) * amp)
        ctx.lineTo(w, h); ctx.closePath()
        ctx.fillStyle = `rgba(${10 + i * 6},${70 + i * 25},${120 + i * 25},0.28)`; ctx.fill()
      }
    },
  },
  sakura: {
    init: (w, h, d) => ({ list: Array.from({ length: 34 }, () => ({ x: rand(0, w), y: rand(-h, h), s: rand(5, 10) * d, v: rand(0.5, 1.2) * d, o: rand(0, TAU), r: rand(0, TAU), sp: rand(-0.02, 0.02), a: rand(0.4, 0.85) })) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#2a1020'], [1, '#4d1b3f']]); ctx.fillRect(0, 0, w, h)
      blob(ctx, w * 0.8, h * 0.1, w * 0.7, 'rgba(255,170,200,A)', 0.14)
      st.list.forEach(p => {
        p.y += p.v; p.r += p.sp; p.x += Math.sin(t * 0.0012 + p.o) * 0.6 * d
        if (p.y > h + 20) { p.y = -20; p.x = rand(0, w) }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(t * 0.002 + p.o)))
        ctx.fillStyle = `rgba(255,${170 + (p.o * 10) % 40},${200},${p.a})`
        ctx.beginPath(); ctx.moveTo(0, -p.s); ctx.quadraticCurveTo(p.s, -p.s * 0.2, 0, p.s); ctx.quadraticCurveTo(-p.s, -p.s * 0.2, 0, -p.s); ctx.fill()
        ctx.restore()
      })
    },
  },
  neonCity: {
    init: (w, h) => ({ st: stars(w, h * 0.5, 40) }),
    frame(ctx, w, h, t, st, d) {
      const hz = h * 0.58
      ctx.fillStyle = vGrad(ctx, hz, [[0, '#12032b'], [0.7, '#5b1670'], [1, '#d6336c']]); ctx.fillRect(0, 0, w, hz)
      drawStars(ctx, st.st, t, d, 0.6)
      const sr = Math.min(w, h) * 0.2, sx = w / 2, sy = hz - sr * 0.4
      const g = ctx.createLinearGradient(0, sy - sr, 0, sy + sr); g.addColorStop(0, '#ffe66d'); g.addColorStop(1, '#ff3d81')
      ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2)
      ctx.fillStyle = '#5b1670'; for (let i = 0; i < 6; i++) ctx.fillRect(sx - sr, sy + sr * (0.0 + i * 0.16), sr * 2, (2 + i * 1.4) * d); ctx.restore()
      ctx.fillStyle = '#0b0316'; ctx.fillRect(0, hz, w, h - hz)
      ctx.strokeStyle = 'rgba(255,61,129,0.7)'; ctx.lineWidth = 1.2 * d
      const cx = w / 2
      for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 8 * d, hz); ctx.lineTo(cx + i * w * 0.14, h); ctx.stroke() }
      const off = (t * 0.0006) % 1
      for (let i = 0; i < 12; i++) { const k = ((i + off) / 12) ** 2.2, y = hz + k * (h - hz); ctx.globalAlpha = 0.25 + k * 0.75; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
      ctx.globalAlpha = 1
    },
  },
  rainGlass: {
    init: (w, h, d) => ({
      drops: Array.from({ length: 26 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(2, 5) * d, v: rand(0, 0.5) * d, hold: rand(0, 200) })),
      still: Array.from({ length: 60 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(0.8, 2.2) * d })),
      lights: Array.from({ length: 6 }, () => ({ x: rand(0, 1), y: rand(0.2, 0.9), c: ['255,180,80', '120,200,255', '255,100,150'][Math.floor(rand(0, 3))], r: rand(0.1, 0.2) })),
    }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#0a1626'], [1, '#1b3556']]); ctx.fillRect(0, 0, w, h)
      st.lights.forEach(l => blob(ctx, w * l.x, h * l.y, Math.max(w, h) * l.r, `rgba(${l.c},A)`, 0.22))
      st.still.forEach(s => { ctx.fillStyle = 'rgba(200,225,255,0.14)'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill() })
      st.drops.forEach(p => {
        if (p.hold > 0) p.hold--; else { p.v = Math.min(p.v + 0.04 * d, 3.2 * d); p.y += p.v; if (Math.random() < 0.02) p.v *= 0.2 }
        if (p.y > h + 30) { p.y = -10; p.x = rand(0, w); p.v = 0; p.hold = rand(0, 120) }
        const tail = Math.max(0, p.v * 14)
        const g = ctx.createLinearGradient(0, p.y - tail, 0, p.y); g.addColorStop(0, 'rgba(200,225,255,0)'); g.addColorStop(1, 'rgba(200,225,255,0.3)')
        ctx.fillStyle = g; ctx.fillRect(p.x - p.r * 0.35, p.y - tail, p.r * 0.7, tail)
        ctx.fillStyle = 'rgba(225,240,255,0.5)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 0.8, p.r, 0, 0, TAU); ctx.fill()
      })
    },
  },
  galaxy: {
    init: (w, h, d) => ({
      st: stars(w, h, 60),
      arms: Array.from({ length: 520 }, (_, i) => { const a = Math.floor(i % 3) * (TAU / 3); const r = Math.pow(Math.random(), 0.7); return { r, a: a + r * 4.2 + rand(-0.35, 0.35), z: rand(0.5, 1.6), c: Math.random() < 0.5 ? '200,180,255' : '150,200,255' } }),
      meteor: null,
    }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, w, h)
      drawStars(ctx, st.st, t, d, 0.8)
      const cx = w / 2, cy = h * 0.46, R = Math.min(w, h * 1.1) * 0.62
      blob(ctx, cx, cy, R * 0.6, 'rgba(180,150,255,A)', 0.28)
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.55); ctx.rotate(t * 0.00005)
      st.arms.forEach(s => { const a = s.a + t * 0.00012 * (1.2 - s.r); ctx.fillStyle = `rgba(${s.c},${0.25 + 0.5 * (1 - s.r)})`; ctx.beginPath(); ctx.arc(Math.cos(a) * s.r * R, Math.sin(a) * s.r * R, s.z * d, 0, TAU); ctx.fill() })
      ctx.restore()
      if (!st.meteor && Math.random() < 0.004) st.meteor = { x: rand(w * 0.3, w), y: rand(0, h * 0.3), l: 0 }
      if (st.meteor) { const m = st.meteor; m.x -= 9 * d; m.y += 5 * d; m.l++
        const g = ctx.createLinearGradient(m.x, m.y, m.x + 80 * d, m.y - 45 * d); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.strokeStyle = g; ctx.lineWidth = 1.6 * d; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + 80 * d, m.y - 45 * d); ctx.stroke()
        if (m.l > 60) st.meteor = null }
    },
  },
  fireflies: {
    init: (w, h, d) => ({ list: Array.from({ length: 26 }, () => ({ x: rand(0, w), y: rand(h * 0.2, h), a: rand(0, TAU), s: rand(0.2, 0.6) * d, p: rand(0, TAU), r: rand(1.6, 3.2) * d })),
      trees: Array.from({ length: 9 }, (_, i) => ({ x: (i / 8) * 1.1 - 0.05, h: rand(0.18, 0.34), w: rand(0.1, 0.18) })) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#03100a'], [1, '#0c2a19']]); ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#020a06'
      st.trees.forEach(tr => { const x = tr.x * w, bw = tr.w * w, th = tr.h * h; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + bw / 2, h - th); ctx.lineTo(x + bw, h); ctx.fill() })
      st.list.forEach(f => {
        f.a += rand(-0.15, 0.15); f.x += Math.cos(f.a) * f.s; f.y += Math.sin(f.a) * f.s
        if (f.x < -10) f.x = w + 10; if (f.x > w + 10) f.x = -10; if (f.y < h * 0.1) f.y = h; if (f.y > h + 10) f.y = h * 0.2
        const k = Math.max(0, Math.sin(t * 0.002 + f.p)) ** 2
        blob(ctx, f.x, f.y, f.r * 7, 'rgba(253,230,120,A)', 0.55 * k)
        ctx.fillStyle = `rgba(255,248,200,${0.2 + 0.8 * k})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.6, 0, TAU); ctx.fill()
      })
    },
  },
  snowGlobe: {
    init: (w, h, d) => ({ list: Array.from({ length: 90 }, () => { const z = rand(0.3, 1); return { x: rand(0, w), y: rand(0, h), z, r: (1 + z * 3) * d, v: (0.3 + z * 1.0) * d, o: rand(0, TAU) } }) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#091428'], [1, '#2b4c78']]); ctx.fillRect(0, 0, w, h)
      blob(ctx, w * 0.5, h * 1.05, w * 0.8, 'rgba(210,230,255,A)', 0.2)
      st.list.forEach(p => {
        p.y += p.v; p.x += Math.sin(t * 0.001 + p.o) * 0.5 * d
        if (p.y > h + 10) { p.y = -10; p.x = rand(0, w) }
        ctx.fillStyle = `rgba(255,255,255,${0.35 + p.z * 0.55})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill()
      })
    },
  },
}


// ───────────────────────── Scene factories (Pro wallpapers) ─────────────────────────
const rgba = (c, a) => `rgba(${c},${a})`

// Soft drifting colour clouds on a dark base
function blobScene(base, colors, speed = 1) {
  return {
    init: (w, h) => ({ st: stars(w, h, 18) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, base); ctx.fillRect(0, 0, w, h)
      colors.forEach((c, i) => {
        const sp = (0.00016 + i * 0.00005) * speed, ph = i * 1.9
        blob(ctx, w * (0.5 + 0.42 * Math.sin(t * sp + ph)), h * (0.5 + 0.38 * Math.cos(t * sp * 1.25 + ph * 1.3)), Math.max(w, h) * (0.5 + 0.1 * i), `rgba(${c},A)`, 0.5)
      })
      drawStars(ctx, st.st, t, d, 0.35)
    },
  }
}

function drawShape(ctx, shape, s, p, t) {
  switch (shape) {
    case 'heart':
      ctx.beginPath(); ctx.moveTo(0, s * 0.35); ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.5, -s, 0, -s * 0.4); ctx.bezierCurveTo(s * 0.5, -s, s, -s * 0.4, 0, s * 0.35); ctx.fill(); break
    case 'star':
      ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s; const a = (i * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) } ctx.closePath(); ctx.fill(); break
    case 'spark':
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(0, 0, s, 0); ctx.quadraticCurveTo(0, 0, 0, s); ctx.quadraticCurveTo(0, 0, -s, 0); ctx.quadraticCurveTo(0, 0, 0, -s); ctx.fill(); break
    case 'leaf':
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.9, 0, 0, s); ctx.quadraticCurveTo(-s * 0.9, 0, 0, -s); ctx.fill(); break
    case 'rect': ctx.fillRect(-s * 0.5, -s * 0.25, s, s * 0.5); break
    case 'streak': ctx.fillRect(-s * 0.04, -s * 2.4, s * 0.08, s * 4.8); break
    case 'glyph': ctx.font = `${s * 2.2}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.ch, 0, 0); break
    default: ctx.beginPath(); ctx.arc(0, 0, s, 0, TAU); ctx.fill()
  }
}

// Generic particle field
function particleScene(c) {
  const mk = (w, h, d, first) => {
    const up = c.dir === 'up'
    const size = rand(c.size[0], c.size[1]) * d
    return {
      x: rand(0, w), y: first ? rand(0, h) : (up ? h + size * 2 : -size * 2),
      s: size, v: rand(c.speed[0], c.speed[1]) * d, o: rand(0, TAU), r: rand(0, TAU), sp: (c.spin || 0) * rand(-1, 1),
      col: c.colors[Math.floor(rand(0, c.colors.length))], a: rand(c.alpha?.[0] ?? 0.5, c.alpha?.[1] ?? 0.95),
      ch: c.chars ? c.chars[Math.floor(rand(0, c.chars.length))] : '', drift: c.dir === 'diag' ? rand(0.4, 1.1) * d : 0,
    }
  }
  return {
    init: (w, h, d) => ({ list: Array.from({ length: c.n }, () => mk(w, h, d, true)), mk }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, c.bg); ctx.fillRect(0, 0, w, h)
      if (c.haze) blob(ctx, w * 0.5, h * c.haze[0], w * 0.9, `rgba(${c.haze[1]},A)`, 0.18)
      st.list.forEach((p, i) => {
        p.y += c.dir === 'up' ? -p.v : p.v
        p.x += (c.sway ? Math.sin(t * 0.0012 + p.o) * c.sway * d : 0) + p.drift
        p.r += p.sp
        const off = p.s * 3
        if (p.y < -off - 10 || p.y > h + off + 10 || p.x > w + off) { st.list[i] = st.mk(w, h, d, false); if (p.drift) st.list[i].x = rand(-w * 0.3, w) ; return }
        const tw = c.twinkle ? 0.45 + 0.55 * Math.sin(t * 0.004 + p.o) : 1
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r)
        ctx.globalAlpha = p.a * tw; ctx.fillStyle = p.col
        if (c.glow) { ctx.shadowColor = p.col; ctx.shadowBlur = p.s * c.glow }
        drawShape(ctx, c.shape, p.s, p, t)
        ctx.restore()
      })
      ctx.globalAlpha = 1; ctx.shadowBlur = 0
    },
  }
}

function wavesScene(sky, sun, layers) {
  return {
    init: () => ({}),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, sky); ctx.fillRect(0, 0, w, h)
      const sy = h * 0.5, sr = Math.min(w, h) * 0.2
      blob(ctx, w / 2, sy, sr * 3, `rgba(${sun},A)`, 0.35)
      ctx.fillStyle = `rgb(${sun})`; ctx.beginPath(); ctx.arc(w / 2, sy, sr, 0, TAU); ctx.fill()
      layers.forEach((col, i) => {
        const base = h * (0.52 + i * 0.1), amp = (12 + i * 6) * d
        ctx.beginPath(); ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 8 * d) ctx.lineTo(x, base + Math.sin(x * 0.007 / (1 + i * 0.25) + t * 0.0008 * (1 + i * 0.4) + i * 2) * amp)
        ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = col; ctx.fill()
      })
    },
  }
}

const SCENES2 = {
  sunsetBlur:   blobScene([[0, '#1a0a14'], [1, '#2b0f1f']], ['249,115,22', '236,72,153', '124,58,237', '251,146,60']),
  oceanBlur:    blobScene([[0, '#031724'], [1, '#062a3a']], ['6,182,212', '37,99,235', '20,184,166', '56,189,248']),
  forestMist:   blobScene([[0, '#03120a'], [1, '#07261a']], ['34,197,94', '20,184,166', '132,204,22', '16,185,129'], 0.8),
  cherryBlur:   blobScene([[0, '#1a050c'], [1, '#2a0814']], ['244,63,94', '236,72,153', '190,18,60', '251,113,133']),
  goldenHour:   blobScene([[0, '#1f1005'], [1, '#2e1a06']], ['245,158,11', '250,204,21', '249,115,22', '253,224,71'], 0.8),
  midnightBlue: blobScene([[0, '#02040f'], [1, '#050a24']], ['59,130,246', '99,102,241', '30,64,175', '129,140,248'], 0.7),
  cottonCandy:  blobScene([[0, '#1b1230'], [1, '#2a1c47']], ['249,168,212', '165,180,252', '147,197,253', '216,180,254']),
  emberGlow:    blobScene([[0, '#140404'], [1, '#2a0a06']], ['239,68,68', '249,115,22', '185,28,28', '251,146,60'], 1.2),
  mintFresh:    blobScene([[0, '#04201b'], [1, '#07302a']], ['45,212,191', '167,243,208', '16,185,129', '94,234,212']),
  violetHaze:   blobScene([[0, '#12072b'], [1, '#1f0d45']], ['168,85,247', '217,70,239', '124,58,237', '192,132,252']),

  hearts:  particleScene({ bg: [[0, '#2a0a1a'], [1, '#5a1034']], n: 26, shape: 'heart', size: [6, 15], speed: [0.5, 1.3], dir: 'up', sway: 0.7, spin: 0.01, colors: ['#fb7185', '#f43f5e', '#fda4af', '#ec4899'], alpha: [0.4, 0.85], glow: 0.8 }),
  starRain: particleScene({ bg: [[0, '#0a0a14'], [1, '#1a1530']], n: 40, shape: 'star', size: [3, 8], speed: [0.3, 1.0], dir: 'down', sway: 0.4, spin: 0.02, colors: ['#fde68a', '#fbbf24', '#fff7ed', '#facc15'], twinkle: true, glow: 2 }),
  autumn:  particleScene({ bg: [[0, '#2b1405'], [1, '#6b2f0a']], n: 30, shape: 'leaf', size: [6, 12], speed: [0.6, 1.5], dir: 'down', sway: 1.1, spin: 0.03, colors: ['#ea580c', '#b45309', '#dc2626', '#f59e0b', '#92400e'], alpha: [0.6, 0.95] }),
  confettiParty: particleScene({ bg: [[0, '#1a0b2e'], [1, '#3b1260']], n: 60, shape: 'rect', size: [5, 10], speed: [0.9, 2.2], dir: 'down', sway: 0.8, spin: 0.08, colors: ['#f472b6', '#60a5fa', '#fbbf24', '#34d399', '#a78bfa', '#fb7185'] }),
  emberRise: particleScene({ bg: [[0, '#120404'], [1, '#4a1208']], n: 46, shape: 'circle', size: [1.2, 3.4], speed: [0.6, 1.9], dir: 'up', sway: 0.9, colors: ['#fb923c', '#f97316', '#fbbf24', '#ef4444'], twinkle: true, glow: 6, haze: [1, '249,115,22'] }),
  lanterns: particleScene({ bg: [[0, '#050a1f'], [1, '#1a1f4a']], n: 16, shape: 'circle', size: [7, 14], speed: [0.25, 0.6], dir: 'up', sway: 0.5, colors: ['#fdba74', '#fcd34d', '#fb923c'], alpha: [0.55, 0.9], glow: 3.5 }),
  rainNight: particleScene({ bg: [[0, '#05080f'], [1, '#101c33']], n: 70, shape: 'streak', size: [3, 6], speed: [7, 13], dir: 'down', colors: ['#93c5fd', '#bfdbfe', '#60a5fa'], alpha: [0.2, 0.5] }),
  sparkle: particleScene({ bg: [[0, '#0a0a0a'], [1, '#1c1608']], n: 42, shape: 'spark', size: [3, 9], speed: [0.05, 0.3], dir: 'up', sway: 0.3, spin: 0.01, colors: ['#fde68a', '#fff', '#fbbf24', '#fef3c7'], twinkle: true, glow: 3 }),
  bubbleSea: particleScene({ bg: [[0, '#06304f'], [1, '#0b5d8a']], n: 26, shape: 'circle', size: [3, 14], speed: [0.4, 1.2], dir: 'up', sway: 0.8, colors: ['rgba(186,230,253,0.55)', 'rgba(125,211,252,0.5)', 'rgba(224,242,254,0.6)'], alpha: [0.35, 0.7], haze: [0.1, '186,230,253'] }),
  dandelion: particleScene({ bg: [[0, '#0a3b3b'], [1, '#14706e']], n: 30, shape: 'spark', size: [2, 6], speed: [0.3, 0.8], dir: 'diag', sway: 0.6, spin: 0.015, colors: ['#ecfeff', '#fff', '#ccfbf1'], alpha: [0.5, 0.9], glow: 3 }),
  notes: particleScene({ bg: [[0, '#1b0a35'], [1, '#3c1170']], n: 22, shape: 'glyph', chars: ['♪', '♫', '♩', '♬'], size: [5, 10], speed: [0.5, 1.2], dir: 'up', sway: 0.9, spin: 0.01, colors: ['#e9d5ff', '#f0abfc', '#c4b5fd', '#fff'], alpha: [0.35, 0.8] }),
  snowflakes: particleScene({ bg: [[0, '#0a1a38'], [1, '#274a7a']], n: 34, shape: 'glyph', chars: ['❄', '❅', '❆'], size: [4, 9], speed: [0.4, 1.1], dir: 'down', sway: 0.8, spin: 0.012, colors: ['#e0f2fe', '#fff', '#bae6fd'], alpha: [0.45, 0.9] }),

  sunsetWaves: wavesScene([[0, '#ff7e5f'], [0.55, '#b8336a'], [1, '#2b1055']], '255,200,120', ['rgba(120,30,90,0.55)', 'rgba(80,20,100,0.65)', 'rgba(50,15,95,0.8)', 'rgba(30,10,70,0.95)']),

  fireworks: {
    init: () => ({ sparks: [], next: 0, first: true }),
    frame(ctx, w, h, t, st, d) {
      if (st.first) { ctx.fillStyle = '#02020c'; ctx.fillRect(0, 0, w, h); st.first = false }
      ctx.fillStyle = 'rgba(2,2,14,0.22)'; ctx.fillRect(0, 0, w, h)
      if (t > st.next) {
        st.next = t + rand(700, 1500)
        const cx = rand(w * 0.15, w * 0.85), cy = rand(h * 0.12, h * 0.5), hue = Math.floor(rand(0, 360))
        for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU, sp = rand(1.2, 3.6) * d; st.sparks.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, hue: hue + rand(-20, 20) }) }
      }
      st.sparks = st.sparks.filter(p => p.life > 0.02)
      st.sparks.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.035 * d; p.vx *= 0.985; p.life *= 0.968; ctx.fillStyle = `hsla(${p.hue},95%,65%,${p.life})`; ctx.beginPath(); ctx.arc(p.x, p.y, 1.8 * d, 0, TAU); ctx.fill() })
    },
  },
  matrix: {
    init: (w, h, d) => { const fs = 14 * d; return { fs, cols: Array.from({ length: Math.ceil(w / fs) }, () => rand(-h / fs, 0)), first: true } },
    frame(ctx, w, h, t, st) {
      if (st.first) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); st.first = false }
      ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(0, 0, w, h)
      ctx.font = `${st.fs}px monospace`
      const chars = '01ABCDEF<>/{}$#ｱｲｳｴｵｶｷ'
      st.cols.forEach((y, i) => {
        ctx.fillStyle = Math.random() < 0.06 ? '#d1fae5' : '#22c55e'
        ctx.fillText(chars[Math.floor(Math.random() * chars.length)], i * st.fs, y * st.fs)
        st.cols[i] = y * st.fs > h && Math.random() > 0.975 ? 0 : y + 0.6
      })
    },
  },
  equalizer: {
    init: () => ({}),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#0b0620'], [1, '#2a0a4a']]); ctx.fillRect(0, 0, w, h)
      const n = 26, bw = w / n
      for (let i = 0; i < n; i++) {
        const v = 0.25 + 0.75 * Math.abs(Math.sin(t * 0.0021 + i * 0.55) * Math.cos(t * 0.0013 + i * 0.3))
        const bh = h * 0.42 * v, x = i * bw + bw * 0.14, y = h * 0.78 - bh
        const g = ctx.createLinearGradient(0, y, 0, h * 0.78); g.addColorStop(0, '#f472b6'); g.addColorStop(1, '#22d3ee')
        ctx.fillStyle = g; ctx.fillRect(x, y, bw * 0.72, bh)
        ctx.fillStyle = 'rgba(34,211,238,0.12)'; ctx.fillRect(x, h * 0.78 + 4 * d, bw * 0.72, bh * 0.5)
      }
    },
  },
  ripples: {
    init: () => ({ list: [], next: 0 }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#04222a'], [1, '#0a4a55']]); ctx.fillRect(0, 0, w, h)
      if (t > st.next) { st.next = t + rand(500, 1100); st.list.push({ x: rand(w * 0.1, w * 0.9), y: rand(h * 0.1, h * 0.9), r: 0 }) }
      st.list = st.list.filter(r => r.r < 170 * d)
      st.list.forEach(r => { r.r += 1.1 * d; for (let k = 0; k < 3; k++) { const rr = r.r - k * 14 * d; if (rr <= 0) continue; ctx.strokeStyle = `rgba(165,243,252,${Math.max(0, 0.5 * (1 - r.r / (170 * d))) * (1 - k * 0.3)})`; ctx.lineWidth = 1.6 * d; ctx.beginPath(); ctx.arc(r.x, r.y, rr, 0, TAU); ctx.stroke() } })
    },
  },
  storm: {
    init: (w, h, d) => ({ rain: Array.from({ length: 90 }, () => ({ x: rand(0, w), y: rand(0, h), v: rand(9, 15) * d, l: rand(10, 22) * d })), flash: 0, bolt: null }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#0a0d14'], [1, '#262d3d']]); ctx.fillRect(0, 0, w, h)
      blob(ctx, w * (0.3 + 0.2 * Math.sin(t * 0.0002)), h * 0.12, w * 0.7, 'rgba(71,85,105,A)', 0.4)
      blob(ctx, w * (0.75 - 0.2 * Math.sin(t * 0.00017)), h * 0.18, w * 0.6, 'rgba(51,65,85,A)', 0.4)
      if (Math.random() < 0.006) { st.flash = 1; let x = rand(w * 0.2, w * 0.8), y = 0; const pts = [[x, y]]; while (y < h * 0.6) { x += rand(-30, 30) * d; y += rand(20, 45) * d; pts.push([x, y]) } st.bolt = pts }
      if (st.flash > 0.02) {
        ctx.fillStyle = `rgba(220,230,255,${st.flash * 0.28})`; ctx.fillRect(0, 0, w, h)
        if (st.bolt) { ctx.strokeStyle = `rgba(255,255,255,${st.flash})`; ctx.lineWidth = 2.2 * d; ctx.shadowColor = '#a5b4fc'; ctx.shadowBlur = 14; ctx.beginPath(); st.bolt.forEach(([bx, by], i) => i ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by)); ctx.stroke(); ctx.shadowBlur = 0 }
        st.flash *= 0.86
      }
      ctx.strokeStyle = 'rgba(180,200,235,0.35)'; ctx.lineWidth = d
      st.rain.forEach(r => { r.y += r.v; r.x -= r.v * 0.18; if (r.y > h) { r.y = -20; r.x = rand(0, w * 1.2) } ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + r.l * 0.18, r.y - r.l); ctx.stroke() })
    },
  },
  mountains: {
    init: (w, h) => ({ st: stars(w, h * 0.5, 40), ridge: [0, 1, 2].map(i => Array.from({ length: 14 }, () => rand(0.35, 1) * (0.28 + i * 0.07))) }),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = vGrad(ctx, h, [[0, '#1a1030'], [0.5, '#7a2a5a'], [0.78, '#e2652a'], [1, '#1a1030']]); ctx.fillRect(0, 0, w, h)
      drawStars(ctx, st.st, t, d, 0.6)
      const cols = ['rgba(60,25,80,0.75)', 'rgba(40,15,65,0.9)', 'rgba(20,8,40,1)']
      st.ridge.forEach((pts, li) => {
        ctx.fillStyle = cols[li]; ctx.beginPath(); ctx.moveTo(0, h)
        const step = w / (pts.length - 1)
        pts.forEach((v, i) => ctx.lineTo(i * step, h * (0.92 - v)))
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill()
        // mist drifting across each ridge
        blob(ctx, ((t * (0.012 + li * 0.01)) % (w * 1.6)) - w * 0.3, h * (0.74 - li * 0.04), w * 0.45, 'rgba(255,200,170,A)', 0.12)
      })
    },
  },
  orbits: {
    init: () => ({}),
    frame(ctx, w, h, t, st, d) {
      ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, w, h)
      const cx = w / 2, cy = h * 0.46
      blob(ctx, cx, cy, Math.min(w, h) * 0.5, 'rgba(139,92,246,A)', 0.4)
      const cols = ['#a78bfa', '#38bdf8', '#f472b6', '#fbbf24', '#34d399']
      cols.forEach((c, i) => {
        const r = (Math.min(w, h) * 0.12) * (i + 1.2), sp = 0.0005 / (1 + i * 0.35)
        ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = d; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.45, 0, 0, TAU); ctx.stroke()
        for (let k = 0; k < 2 + (i % 2); k++) {
          const a = t * sp + (k * TAU) / (2 + (i % 2)) + i
          ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 12
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.45, (3 + (i % 3)) * d, 0, TAU); ctx.fill()
        }
      })
      ctx.shadowBlur = 0
    },
  },
}
Object.assign(SCENES, SCENES2)

export default function ChatBackgroundAnimation({ theme, wallpaperUrl }) {
  const canvasRef = useRef(null)
  const id = LEGACY_THEME[theme] || theme
  const scene = !wallpaperUrl ? SCENES[id] : null

  useEffect(() => {
    if (!scene) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let w = 0, h = 0, st, raf, last = 0, running = true
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const setup = () => {
      w = canvas.width = Math.max(1, Math.floor(canvas.offsetWidth * dpr))
      h = canvas.height = Math.max(1, Math.floor(canvas.offsetHeight * dpr))
      st = scene.init(w, h, dpr)
    }
    setup()
    const onResize = () => setup()
    window.addEventListener('resize', onResize)

    const loop = (now) => {
      if (!running) return
      raf = requestAnimationFrame(loop)
      if (now - last < 33) return // ~30fps keeps phones cool
      last = now
      scene.frame(ctx, w, h, now, st, dpr)
    }
    if (reduce) scene.frame(ctx, w, h, 4000, st, dpr)
    else raf = requestAnimationFrame(loop)

    const onVis = () => { if (document.hidden) { running = false; cancelAnimationFrame(raf) } else if (!reduce && !running) { running = true; raf = requestAnimationFrame(loop) } }
    document.addEventListener('visibilitychange', onVis)
    return () => { running = false; cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis) }
  }, [id, wallpaperUrl])

  if (wallpaperUrl) {
    return (
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0, backgroundImage: `url(${wallpaperUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)' }} />
      </div>
    )
  }
  if (!scene) return null
  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }} />
      {/* soft scrim keeps message text readable on bright scenes */}
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', background: 'linear-gradient(180deg,rgba(0,0,0,0.18),rgba(0,0,0,0.32))' }} />
    </>
  )
}

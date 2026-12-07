import { useEffect, useRef, useState } from 'react'
import { RiPauseFill, RiPlayFill } from 'react-icons/ri'

const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
let current = null   // only one voice note plays at a time

/** Voice note player: play/pause, a seekable bar and the time. */
const seeded = (seed, n = 40) => { let x = (seed || 7) * 9301 + 49297; return Array.from({ length: n }, () => { x = (x * 9301 + 49297) % 233280; return 18 + Math.round((x / 233280) * 70) }) }

export default function AudioBubble({ src, duration = 0, mine = false, waveform = null }) {
    const wave = (Array.isArray(waveform) && waveform.length > 4) ? waveform : seeded(String(src || '').length + Math.round(duration || 0))
    const a = useRef(null)
    const [playing, setPlaying] = useState(false)
    const [t, setT] = useState(0)
    const [dur, setDur] = useState(duration || 0)
    const [err, setErr] = useState(false)

    useEffect(() => () => { try { a.current?.pause() } catch {} ; if (current === a.current) current = null }, [])

    const toggle = (e) => {
        e.stopPropagation()
        const el = a.current; if (!el) return
        if (playing) { el.pause(); return }
        if (current && current !== el) { try { current.pause() } catch {} }
        current = el
        el.play().catch(() => setErr(true))
    }
    const seek = (e) => {
        e.stopPropagation()
        const el = a.current; if (!el || !dur) return
        const r = e.currentTarget.getBoundingClientRect()
        el.currentTime = Math.min(dur, Math.max(0, ((e.clientX - r.left) / r.width) * dur))
        setT(el.currentTime)
    }
    const pct = dur ? Math.min(100, (t / dur) * 100) : 0
    const fg = '#fff', track = 'rgba(255,255,255,0.3)'

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 210, padding: '4px 2px' }} onClick={e => e.stopPropagation()}>
            <audio ref={a} src={src} preload="metadata"
                onLoadedMetadata={e => { const d = e.currentTarget.duration; if (isFinite(d) && d > 0) setDur(d) }}
                onTimeUpdate={e => setT(e.currentTarget.currentTime)}
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
                onEnded={() => { setPlaying(false); setT(0) }} onError={() => setErr(true)} />
            <button onClick={toggle} aria-label={playing ? 'Pause voice note' : 'Play voice note'} style={{ width: 38, height: 38, borderRadius: '50%', border: 'none', background: mine ? 'rgba(255,255,255,0.25)' : '#ff5c00', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, flexShrink: 0 }}>
                {playing ? <RiPauseFill size={22} /> : <RiPlayFill size={22} />}
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
                <div onClick={seek} style={{ height: 28, display: 'flex', alignItems: 'center', gap: 2, cursor: 'pointer' }}>
                    {wave.map((h, i) => {
                        const done = (i / wave.length) * 100 < pct
                        return <span key={i} style={{ flex: 1, minWidth: 2, maxWidth: 4, height: `${Math.max(14, Math.min(100, h))}%`, borderRadius: 2, background: done ? fg : track, transition: 'background .12s' }} />
                    })}
                </div>
                <div style={{ fontSize: 11, opacity: 0.8, marginTop: 2 }}>{err ? 'Cannot play' : fmt(playing || t > 0 ? t : dur)}</div>
            </div>
        </div>
    )
}

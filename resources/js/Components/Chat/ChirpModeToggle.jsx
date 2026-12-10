import { useEffect, useRef, useState } from 'react'
import axios from 'axios'

/** "Chirp: Chill / Savage" — shown at the top of the Chirp chat. */
export default function ChirpModeToggle({ compact = false }) {
    const [open, setOpen] = useState(false)
    const [mode, setMode] = useState('chill')
    const [err, setErr] = useState(null)
    const boxRef = useRef(null)
    // close on any tap outside (a fixed backdrop doesn't work inside the blurred header)
    useEffect(() => {
        if (!open) return
        const away = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
        document.addEventListener('pointerdown', away, true)
        return () => document.removeEventListener('pointerdown', away, true)
    }, [open])
    useEffect(() => { axios.get('/api/chirp/mode').then(r => setMode(r.data?.mode || 'chill')).catch(() => {}) }, [])

    const pick = async (m) => {
        setOpen(false)
        if (m === mode) return
        const prev = mode
        setMode(m); setErr(null)
        try { await axios.patch('/api/chirp/mode', { mode: m }) }
        catch (e) { setMode(prev); setErr(e?.response?.data?.message || 'Could not switch mode.') }
    }
    const Btn = ({ id, label, hint }) => (
        <button type="button" onClick={() => pick(id)} aria-pressed={mode === id}
            style={{ flex: 1, padding: '8px 10px', border: 'none', borderRadius: 999, cursor: 'pointer', fontWeight: 800, fontSize: 12.5,
                background: mode === id ? (id === 'savage' ? 'linear-gradient(135deg,#ef4444,#f97316)' : 'linear-gradient(135deg,#38bdf8,#6366f1)') : 'transparent',
                color: mode === id ? '#fff' : 'rgba(255,255,255,0.55)', transition: 'all .2s' }}>
            {label}<span style={{ fontWeight: 500, opacity: 0.85 }}> · {hint}</span>
        </button>
    )
    if (compact) {
        const saved = mode === 'savage'
        return (
            <div ref={boxRef} style={{ position: 'relative' }}>
                <button type="button" onClick={() => setOpen(o => !o)} aria-label="Chirp mood"
                    style={{ height: 32, padding: '0 10px', borderRadius: 999, border: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 12, color: '#fff', whiteSpace: 'nowrap',
                        background: saved ? 'linear-gradient(135deg,#ef4444,#f97316)' : 'linear-gradient(135deg,#38bdf8,#6366f1)' }}>
                    {saved ? '🔥 Savage' : '😊 Chill'}
                </button>
                {open && (<>
                    <div style={{ position: 'absolute', top: 42, right: 0, zIndex: 41, width: 250, padding: 12, borderRadius: 18, background: 'rgba(24,24,24,0.96)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
                        <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.6)' }}>Chirp's mood</p>
                        <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(255,255,255,0.07)' }}>
                            <Btn id="chill" label="Chill" hint="friendly" />
                            <Btn id="savage" label="Savage" hint="roasts" />
                        </div>
                        <p style={{ margin: '8px 2px 0', fontSize: 11.5, color: err ? '#fca5a5' : 'rgba(255,255,255,0.4)' }}>
                            {err || (saved ? 'Chirp will roast you. Serious issues still get a serious answer.' : 'Chirp keeps it warm and fun.')}
                        </p>
                    </div>
                </>)}
            </div>
        )
    }
    return (
        <div style={{ margin: '0 auto 14px', maxWidth: 340, padding: '0 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: 4, borderRadius: 999, background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <Btn id="chill" label="Chill" hint="friendly" />
                <Btn id="savage" label="Savage" hint="roasts" />
            </div>
            <p style={{ margin: '6px 0 0', textAlign: 'center', fontSize: 11.5, color: err ? '#fca5a5' : 'rgba(255,255,255,0.35)' }}>
                {err || (mode === 'savage' ? 'Chirp will roast you. Serious issues still get a serious answer.' : 'Chirp keeps it warm and fun.')}
            </p>
        </div>
    )
}

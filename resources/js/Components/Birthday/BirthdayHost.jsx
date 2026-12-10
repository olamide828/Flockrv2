import { useEffect, useRef, useState } from 'react'
import { usePage } from '@inertiajs/react'
import axios from 'axios'
import { zodiacFor } from '@/lib/zodiac'
import DobForm from './DobForm'

const Z = 6000
const CONFETTI = ['#ff5c00', '#facc15', '#38bdf8', '#a78bfa', '#34d399', '#f472b6']
const CSS = `
@keyframes bdFall{0%{transform:translateY(-10vh) rotate(0);opacity:1}100%{transform:translateY(110vh) rotate(540deg);opacity:.9}}
@keyframes bdPop{0%{transform:scale(.85);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes bdUp{0%{transform:translateY(100%)}100%{transform:translateY(0)}}
@keyframes bdFill{from{width:0}to{width:100%}}`

function Confetti() {
    const bits = useRef(Array.from({ length: 36 }, (_, i) => ({ l: Math.random() * 100, d: Math.random() * 2.5, t: 3 + Math.random() * 3, c: CONFETTI[i % CONFETTI.length], w: 6 + Math.random() * 6 }))).current
    return <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        {bits.map((b, i) => <span key={i} style={{ position: 'absolute', top: 0, left: `${b.l}%`, width: b.w, height: b.w * 1.6, background: b.c, borderRadius: 2, animation: `bdFall ${b.t}s linear ${b.d}s infinite` }} />)}
    </div>
}

/* ── One-time, skippable "when's your birthday?" sheet ── */
function DobSheet({ onClose }) {
    const [v, setV] = useState({ month: null, day: null, year: null, public: true })
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const ok = !!(v.month && v.day && v.year)
    const save = async () => {
        setBusy(true); setErr('')
        try { await axios.put('/api/birthday', { month: v.month, day: v.day, year: v.year, public: v.public }); onClose() }
        catch (e) { setErr(e?.response?.data?.message || 'Could not save. Try again.'); setBusy(false) }
    }
    const skip = () => { axios.post('/api/birthday/skip').catch(() => {}); onClose() }
    return (
        <div style={{ position: 'fixed', inset: 0, zIndex: Z, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={skip}>
            <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 460, maxHeight: '92dvh', overflowY: 'auto', background: '#121212', borderRadius: '24px 24px 0 0', padding: '22px 20px calc(22px + env(safe-area-inset-bottom))', animation: 'bdUp .28s ease', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: 34, textAlign: 'center' }}>🎂</div>
                <h3 style={{ margin: '6px 0 4px', color: '#fff', fontSize: 20, textAlign: 'center' }}>When's your birthday?</h3>
                <p style={{ margin: '0 0 18px', color: 'rgba(255,255,255,0.55)', fontSize: 13.5, textAlign: 'center' }}>So we can celebrate you and keep what you see suitable for your age.</p>
                <DobForm requireYear value={v} onChange={setV} />
                {err && <p style={{ color: '#fca5a5', fontSize: 12.5, margin: '12px 0 0' }}>{err}</p>}
                <button type="button" disabled={!ok || busy} onClick={save} style={{ width: '100%', marginTop: 18, padding: 14, borderRadius: 14, border: 'none', background: ok ? '#ff5c00' : 'rgba(255,255,255,0.1)', color: ok ? '#fff' : 'rgba(255,255,255,0.4)', fontWeight: 800, fontSize: 15, cursor: ok ? 'pointer' : 'not-allowed' }}>{busy ? 'Saving…' : 'Save'}</button>
                <button type="button" onClick={skip} style={{ width: '100%', marginTop: 8, padding: 12, background: 'none', border: 'none', color: 'rgba(255,255,255,0.55)', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>Not now</button>
            </div>
        </div>
    )
}

/* ── Swipeable story-style memory cards ── */
function Memories({ cards, name, onClose }) {
    const all = [...cards, { key: 'end', emoji: '🎉', title: `Here's to another year, ${name}`, text: 'Thank you for being part of Flockr. Your best days are ahead.' }]
    const [i, setI] = useState(0)
    const down = useRef(null)
    const go = (d) => setI(x => { const n = x + d; if (n < 0) return 0; if (n >= all.length) { onClose(); return x } return n })
    useEffect(() => { const t = setTimeout(() => go(1), 6500); return () => clearTimeout(t) }, [i])
    const c = all[i]
    const onUp = (e) => {
        const s = down.current; down.current = null
        if (!s) return
        const dx = e.clientX - s.x, dy = e.clientY - s.y
        if (dy > 90 && Math.abs(dy) > Math.abs(dx)) return onClose()
        if (Math.abs(dx) > 50) return go(dx < 0 ? 1 : -1)
        const w = e.currentTarget.getBoundingClientRect()
        go(e.clientX - w.left < w.width * 0.33 ? -1 : 1)
    }
    return (
        <div style={{ position: 'fixed', inset: 0, zIndex: Z + 1, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY } }} onPointerUp={onUp} style={{ position: 'relative', width: '100%', maxWidth: 440, height: '100dvh', maxHeight: 820, background: `linear-gradient(160deg, #1a0f2e, #2b1208 70%, #120a00)`, overflow: 'hidden', touchAction: 'pan-y', userSelect: 'none' }}>
                <Confetti />
                <div style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 10px)', left: 12, right: 12, display: 'flex', gap: 4, zIndex: 3 }}>
                    {all.map((_, k) => (
                        <div key={k} style={{ flex: 1, height: 3, borderRadius: 3, background: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', background: '#fff', width: k < i ? '100%' : 0, animation: k === i ? 'bdFill 6.5s linear forwards' : 'none' }} />
                        </div>
                    ))}
                </div>
                <button type="button" aria-label="Close" onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()} onClick={onClose} style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 22px)', right: 12, zIndex: 4, width: 36, height: 36, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.12)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>✕</button>
                <div key={c.key} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 32px', textAlign: 'center', animation: 'bdPop .4s ease' }}>
                    <div style={{ fontSize: 64 }}>{c.emoji}</div>
                    {c.big && <div style={{ fontSize: 84, fontWeight: 900, color: '#ff8a4d', lineHeight: 1.05, margin: '10px 0 0', letterSpacing: -2 }}>{c.big}</div>}
                    <h2 style={{ color: '#fff', fontSize: 24, margin: '14px 0 10px', fontWeight: 800 }}>{c.title}</h2>
                    <p style={{ color: 'rgba(255,255,255,0.78)', fontSize: 16.5, lineHeight: 1.55, margin: 0 }}>{c.text}</p>
                </div>
                <p style={{ position: 'absolute', bottom: 'calc(env(safe-area-inset-bottom) + 14px)', left: 0, right: 0, textAlign: 'center', color: 'rgba(255,255,255,0.35)', fontSize: 11.5, margin: 0 }}>Tap or swipe to move on</p>
            </div>
        </div>
    )
}

/** "See my memories" button for anywhere in the app (Settings), available all year. */
export function MemoriesLauncher({ name, style }) {
    const [cards, setCards] = useState(null)
    const [busy, setBusy] = useState(false)
    const open = async () => {
        setBusy(true)
        try { const { data } = await axios.get('/api/memories'); setCards(data.cards || []) } catch { setCards([]) }
        setBusy(false)
    }
    return <>
        <style>{CSS}</style>
        <button type="button" onClick={open} disabled={busy} style={{ background: 'none', border: 'none', padding: 0, color: '#ff8a4d', fontWeight: 700, fontSize: 13, cursor: 'pointer', ...style }}>{busy ? 'Loading…' : 'See my memories'}</button>
        {cards && <Memories cards={cards} name={(name || '').split(' ')[0]} onClose={() => setCards(null)} />}
    </>
}

/* ── The birthday greeting ── */
function BirthdayModal({ user, birthday, onClose }) {
    const sign = zodiacFor(birthday.month, birthday.day)
    const [cards, setCards] = useState(null)
    const [loading, setLoading] = useState(false)
    const first = (user?.name || user?.username || '').split(' ')[0]

    const open = async () => {
        setLoading(true)
        try { const { data } = await axios.get('/api/memories'); setCards(data.cards || []) } catch { setCards([]) }
        setLoading(false)
    }
    if (cards) return <Memories cards={cards} name={first} onClose={onClose} />
    return (
        <div style={{ position: 'fixed', inset: 0, zIndex: Z, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <Confetti />
            <div style={{ position: 'relative', width: '100%', maxWidth: 380, padding: '30px 24px 22px', borderRadius: 26, background: '#141414', border: '1px solid rgba(255,255,255,0.1)', textAlign: 'center', animation: 'bdPop .35s ease' }}>
                <div style={{ fontSize: 56 }}>🎂</div>
                <h2 style={{ margin: '8px 0 6px', color: '#fff', fontSize: 24, fontWeight: 800 }}>Happy birthday, {first}!</h2>
                <p style={{ margin: '0 0 14px', color: 'rgba(255,255,255,0.7)', fontSize: 14.5, lineHeight: 1.55 }}>The whole Flockr family is celebrating you today.</p>
                {sign && (
                    <div style={{ margin: '0 0 18px', padding: '12px 14px', borderRadius: 16, background: 'rgba(255,255,255,0.06)', textAlign: 'left' }}>
                        <div style={{ color: '#ff8a4d', fontWeight: 800, fontSize: 13, marginBottom: 4 }}>{sign.sym} {sign.name}</div>
                        <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13.5, lineHeight: 1.5 }}>{sign.note} Here's to a great year ahead. You've got this. 💪</div>
                    </div>
                )}
                <button type="button" onClick={open} disabled={loading} style={{ width: '100%', padding: 14, borderRadius: 14, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>{loading ? 'Loading…' : 'See my memories'}</button>
                <button type="button" onClick={onClose} style={{ width: '100%', marginTop: 6, padding: 12, background: 'none', border: 'none', color: 'rgba(255,255,255,0.55)', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>Thanks!</button>
            </div>
        </div>
    )
}

export default function BirthdayHost() {
    const { auth, birthday } = usePage().props
    const [stage, setStage] = useState(null) // 'greet' | 'prompt'
    const handled = useRef(false)

    useEffect(() => {
        if (handled.current || !auth?.user || !birthday) return
        if (birthday.greet) {
            handled.current = true
            axios.post('/api/birthday/seen').catch(() => {}) // one greeting per year, even if they close it fast
            setStage('greet')
        } else if (birthday.prompt) {
            handled.current = true
            const t = setTimeout(() => setStage('prompt'), 4000)
            return () => clearTimeout(t)
        }
    }, [auth?.user?.id, birthday?.greet, birthday?.prompt])

    if (!stage) return null
    return <>
        <style>{CSS}</style>
        {stage === 'greet' && <BirthdayModal user={auth.user} birthday={birthday} onClose={() => setStage(null)} />}
        {stage === 'prompt' && <DobSheet onClose={() => setStage(null)} />}
    </>
}

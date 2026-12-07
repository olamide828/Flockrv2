import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { RiCloseLine, RiMusic2Fill, RiPauseFill, RiPlayFill, RiSearchLine, RiCheckLine, RiShoppingBag3Line } from 'react-icons/ri'

const sheet = { position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 4700, background: '#121212', borderRadius: '20px 20px 0 0', maxHeight: '78vh', display: 'flex', flexDirection: 'column', color: '#fff', paddingBottom: 'env(safe-area-inset-bottom)' }
const scrim = { position: 'fixed', inset: 0, zIndex: 4690, background: 'rgba(0,0,0,0.55)' }

function Head({ title, onClose }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px 8px' }}>
            <strong style={{ fontSize: 16 }}>{title}</strong>
            <button onClick={onClose} aria-label="Close" style={{ width: 34, height: 34, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><RiCloseLine size={20} /></button>
        </div>
    )
}

export function MusicPicker({ onPick, onClose }) {
    const [tab, setTab] = useState('library')
    const [q, setQ] = useState('')
    const [items, setItems] = useState([])
    const [loading, setLoading] = useState(false)
    const [playing, setPlaying] = useState(null)
    const audio = useRef(null)

    useEffect(() => () => { try { audio.current?.pause() } catch {} }, [])

    useEffect(() => {
        let alive = true
        setLoading(true)
        const t = setTimeout(async () => {
            try {
                const r = tab === 'saved'
                    ? await axios.get('/api/users/me/saved-sounds')
                    : await axios.get('/api/sounds', { params: { tab, q } })
                const list = Array.isArray(r.data) ? r.data : (r.data?.data || [])
                if (alive) setItems(list.filter(s => s.url))
            } catch { if (alive) setItems([]) } finally { if (alive) setLoading(false) }
        }, 250)
        return () => { alive = false; clearTimeout(t) }
    }, [tab, q])

    const toggle = (s) => {
        try {
            if (playing === s.id) { audio.current?.pause(); setPlaying(null); return }
            audio.current?.pause()
            const a = new Audio(s.url); a.onended = () => setPlaying(null); audio.current = a
            a.play().catch(() => {}); setPlaying(s.id)
        } catch {}
    }

    return createPortal(
        <>
            <div style={scrim} onClick={onClose} />
            <div style={sheet} role="dialog" aria-label="Add music">
                <Head title="Add music" onClose={onClose} />
                <div style={{ display: 'flex', gap: 8, padding: '0 16px 8px', overflowX: 'auto' }}>
                    {[['library', 'Library'], ['creators', 'Creator sounds'], ['saved', 'Saved']].map(([id, l]) => (
                        <button key={id} onClick={() => setTab(id)} style={{ height: 34, padding: '0 14px', borderRadius: 999, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 13, background: tab === id ? '#fff' : 'rgba(255,255,255,0.1)', color: tab === id ? '#000' : '#fff' }}>{l}</button>
                    ))}
                </div>
                {tab !== 'saved' && (
                    <div style={{ margin: '0 16px 8px', position: 'relative' }}>
                        <RiSearchLine size={16} style={{ position: 'absolute', left: 14, top: 13, opacity: 0.6 }} />
                        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search songs or artists" style={{ width: '100%', height: 42, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', padding: '0 16px 0 38px', fontSize: 16, outline: 'none', boxSizing: 'border-box' }} />
                    </div>
                )}
                <div style={{ overflowY: 'auto', padding: '0 8px 12px', minHeight: 160 }}>
                    {loading && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13 }}>Loading…</p>}
                    {!loading && items.length === 0 && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13, padding: 24 }}>{tab === 'saved' ? 'You have not saved any sounds yet.' : 'No sounds found.'}</p>}
                    {items.map(s => (
                        <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px', borderRadius: 12 }}>
                            <button onClick={() => toggle(s)} aria-label={playing === s.id ? 'Pause' : 'Play'} style={{ position: 'relative', width: 46, height: 46, borderRadius: 10, border: 'none', padding: 0, overflow: 'hidden', cursor: 'pointer', background: 'linear-gradient(135deg,#ff5c00,#7c3aed)', flexShrink: 0 }}>
                                {s.cover_url && <img src={s.cover_url} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
                                <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.35)', color: '#fff' }}>{playing === s.id ? <RiPauseFill size={20} /> : <RiPlayFill size={20} />}</span>
                            </button>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</div>
                                <div style={{ fontSize: 12, opacity: 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.artist || 'Unknown artist'}</div>
                            </div>
                            <button onClick={() => { try { audio.current?.pause() } catch {}; onPick(s) }} style={{ height: 34, padding: '0 16px', borderRadius: 999, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>Use</button>
                        </div>
                    ))}
                </div>
            </div>
        </>, document.body)
}

export function ProductPicker({ selected, onChange, onClose, max = 3 }) {
    const [items, setItems] = useState(null)
    useEffect(() => { axios.get('/api/stories/my-products').then(r => setItems(r.data || [])).catch(() => setItems([])) }, [])
    const toggle = (p) => {
        const has = selected.some(x => x.id === p.id)
        if (has) onChange(selected.filter(x => x.id !== p.id))
        else if (selected.length < max) onChange([...selected, p])
    }
    return createPortal(
        <>
            <div style={scrim} onClick={onClose} />
            <div style={sheet} role="dialog" aria-label="Tag products">
                <Head title={`Tag products (${selected.length}/${max})`} onClose={onClose} />
                <div style={{ overflowY: 'auto', padding: '0 12px 12px', minHeight: 160 }}>
                    {items === null && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13 }}>Loading…</p>}
                    {items && items.length === 0 && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13, padding: 24 }}>You have no live products to tag yet.</p>}
                    {(items || []).map(p => {
                        const on = selected.some(x => x.id === p.id)
                        return (
                            <button key={p.id} onClick={() => toggle(p)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: 8, border: 'none', background: on ? 'rgba(255,92,0,0.14)' : 'transparent', borderRadius: 12, cursor: 'pointer', color: '#fff', textAlign: 'left' }}>
                                {p.image ? <img src={p.image} alt="" style={{ width: 46, height: 46, borderRadius: 10, objectFit: 'cover' }} /> : <span style={{ width: 46, height: 46, borderRadius: 10, background: '#222', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><RiShoppingBag3Line /></span>}
                                <span style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ display: 'block', fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                                    <span style={{ display: 'block', fontSize: 12, opacity: 0.6 }}>₦{Number(p.price || 0).toLocaleString()}</span>
                                </span>
                                <span style={{ width: 24, height: 24, borderRadius: '50%', border: on ? 'none' : '2px solid rgba(255,255,255,0.3)', background: on ? '#ff5c00' : 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{on && <RiCheckLine size={16} />}</span>
                            </button>
                        )
                    })}
                </div>
                <div style={{ padding: '4px 16px 14px' }}><button onClick={onClose} style={{ width: '100%', height: 46, borderRadius: 999, border: 'none', background: '#fff', color: '#000', fontWeight: 800, cursor: 'pointer' }}>Done</button></div>
            </div>
        </>, document.body)
}

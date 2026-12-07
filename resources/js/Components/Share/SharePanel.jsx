import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import StoryShareComposer from '@/Components/Story/StoryShareComposer'
import { RiAddLine, RiCheckLine, RiLock2Line, RiSearchLine, RiArrowLeftLine, RiLoader4Line } from 'react-icons/ri'

const Av = ({ u, size = 56 }) => u?.avatar_url
    ? <img src={u.avatar_url} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
    : <span style={{ width: size, height: size, borderRadius: '50%', background: '#2a2a2a', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{Array.from(u?.name || '?')[0]}</span>

const short = (n = '') => (n.length > 9 ? n.slice(0, 8) + '…' : n)
const LABEL = { video: 'video', post: 'post', product: 'product', profile: 'profile', room: 'room', sound: 'sound', comment: 'comment', story: 'story' }
const hintFor = (t) => `You can send a ${LABEL[t] || 'post'} to people who follow you back, or after you have chatted at least once.`

/** Searchable overlay: people I follow / who follow me / my chat partners. */
function SearchOverlay({ onClose, selected, toggle, hint, label }) {
    const [q, setQ] = useState('')
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(false)
    const ref = useRef(null)
    useEffect(() => { ref.current?.focus() }, [])
    useEffect(() => {
        let alive = true; setLoading(true)
        const t = setTimeout(() => axios.get('/api/share/search', { params: { q } }).then(r => alive && setRows(r.data || [])).catch(() => alive && setRows([])).finally(() => alive && setLoading(false)), 250)
        return () => { alive = false; clearTimeout(t) }
    }, [q])
    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 4500, background: '#0b0b0b', color: '#fff', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 'max(12px, env(safe-area-inset-top)) 12px 10px' }}>
                <button onClick={onClose} aria-label="Back" style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><RiArrowLeftLine size={22} /></button>
                <input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder={`Send this ${label} to…`} style={{ flex: 1, height: 42, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', padding: '0 16px', fontSize: 16, outline: 'none' }} />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '4px 8px' }}>
                {loading && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13 }}>Searching…</p>}
                {!loading && rows.length === 0 && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13, padding: 24 }}>Nobody found. You can only search people you follow, who follow you, or have chatted with.</p>}
                {rows.map(u => {
                    const on = selected.has(u.id)
                    return (
                        <button key={u.id} onClick={() => u.can_send ? toggle(u) : hint()} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '10px 8px', border: 'none', background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer', opacity: u.can_send ? 1 : 0.5 }}>
                            <Av u={u} size={46} />
                            <span style={{ flex: 1, minWidth: 0 }}>
                                <span style={{ display: 'block', fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name}</span>
                                <span style={{ display: 'block', fontSize: 12, opacity: 0.6 }}>@{u.username}</span>
                            </span>
                            {u.can_send
                                ? <span style={{ width: 24, height: 24, borderRadius: '50%', border: on ? 'none' : '2px solid rgba(255,255,255,0.3)', background: on ? '#ff5c00' : 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{on && <RiCheckLine size={16} />}</span>
                                : <RiLock2Line size={18} />}
                        </button>
                    )
                })}
            </div>
            {selected.size > 0 && <div style={{ padding: '10px 16px calc(env(safe-area-inset-bottom) + 14px)' }}><button onClick={onClose} style={{ width: '100%', height: 48, borderRadius: 999, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>Done ({selected.size} selected)</button></div>}
        </div>, document.body)
}

/**
 * Share row for a Flockr video or a community post.
 *  type: 'video' | 'post'     id: video ulid / post id
 *  onShared(newCount)  – called after any successful share so the card can update its counter
 */
export default function SharePanel({ type, id, onShared, preview }) {
    const [data, setData] = useState(null)
    const [sel, setSel] = useState(() => new Map())     // id -> user
    const [note, setNote] = useState('')
    const [state, setState] = useState('idle')          // idle | sending | sent
    const [story, setStory] = useState('idle')          // idle | busy | done
    const [msg, setMsg] = useState('')
    const [search, setSearch] = useState(false)
    const [composing, setComposing] = useState(false)

    useEffect(() => { axios.get('/api/share/suggestions').then(r => setData(r.data)).catch(() => setData({ me: null, people: [] })) }, [])

    const label = LABEL[type] || 'post'
    const canStory = type === 'video' || type === 'post'
    const hint = () => { setMsg(hintFor(type)); setTimeout(() => setMsg(''), 3500) }
    const toggle = (u) => setSel(prev => { const n = new Map(prev); n.has(u.id) ? n.delete(u.id) : (n.size < 10 && n.set(u.id, u)); return n })
    const selectedIds = new Set(sel.keys())

    const toStory = () => { if (story === 'idle') setComposing(true) }

    const send = async () => {
        if (!sel.size || state === 'sending') return
        setState('sending')
        try {
            const r = await axios.post('/api/share/send', { type, id, user_ids: [...sel.keys()], note: note.trim() || undefined })
            onShared?.(r.data?.shares_count)
            const failed = r.data?.failed?.length || 0
            setState('sent'); setSel(new Map()); setNote('')
            setMsg(failed ? `Sent. Can't share this ${label} with ${failed} ${failed > 1 ? 'people' : 'person'}.` : 'Sent!')
        } catch (e) {
            setState('idle'); setMsg(e.response?.data?.message || `Can't share this ${label}. Try again.`)
        }
        setTimeout(() => { setMsg(''); setState('idle') }, 3000)
    }

    const tile = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', flexShrink: 0, width: 66, padding: 0, color: '#fff' }
    const me = data?.me

    return (
        <div>
            <div style={{ display: 'flex', gap: 14, padding: '0 16px 10px', overflowX: 'auto', scrollbarWidth: 'none', alignItems: 'flex-start' }}>
                {/* my story */}
                {canStory && <button onClick={toStory} style={tile} aria-label="Add to your story">
                    <span style={{ position: 'relative', display: 'block', width: 56, height: 56 }}>
                        <Av u={me || {}} size={56} />
                        <span style={{ position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: '50%', background: story === 'done' ? '#10B981' : '#1d9bf0', border: '2px solid #121212', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                            {story === 'busy' ? <RiLoader4Line size={13} className="animate-spin" /> : story === 'done' ? <RiCheckLine size={13} /> : <RiAddLine size={15} />}
                        </span>
                    </span>
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)' }}>Your story</span>
                </button>}

                {data === null && [0, 1, 2, 3].map(k => <div key={k} style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,0.07)', flexShrink: 0 }} />)}

                {(data?.people || []).map(u => {
                    const on = sel.has(u.id)
                    return (
                        <button key={u.id} onClick={() => u.can_send ? toggle(u) : hint()} style={{ ...tile, opacity: u.can_send ? 1 : 0.45 }} aria-label={u.name}>
                            <span style={{ position: 'relative', display: 'block', width: 56, height: 56 }}>
                                <Av u={u} size={56} />
                                {on && <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'rgba(255,92,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #ff5c00' }}><RiCheckLine size={26} /></span>}
                                {!u.can_send && <span style={{ position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, borderRadius: '50%', background: '#333', border: '2px solid #121212', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><RiLock2Line size={11} /></span>}
                            </span>
                            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', whiteSpace: 'nowrap' }}>{short(u.name)}</span>
                        </button>
                    )
                })}

                {/* end of the row: search */}
                <button onClick={() => setSearch(true)} style={tile} aria-label="Search people">
                    <span style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,0.1)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><RiSearchLine size={24} /></span>
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)' }}>Search</span>
                </button>
            </div>

            {msg && <p style={{ margin: '0 16px 8px', fontSize: 12, color: 'rgba(255,255,255,0.65)', textAlign: 'center' }}>{msg}</p>}

            {sel.size > 0 && (
                <div style={{ display: 'flex', gap: 8, padding: '0 16px 12px' }}>
                    <input value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Write a message…" style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', padding: '0 16px', fontSize: 16, outline: 'none' }} />
                    <button onClick={send} disabled={state === 'sending'} style={{ height: 44, padding: '0 20px', borderRadius: 999, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 800, cursor: 'pointer', opacity: state === 'sending' ? 0.6 : 1 }}>{state === 'sending' ? '…' : `Send (${sel.size})`}</button>
                </div>
            )}

            {composing && <StoryShareComposer item={{ type, id, thumbnail: preview?.thumbnail, title: preview?.title, owner: preview?.owner }} onClose={() => setComposing(false)}
                onDone={(d) => { setStory('done'); onShared?.(d?.shares_count); setMsg(d?.already ? 'Already on your story.' : 'Added to your story.'); setTimeout(() => setMsg(''), 3000) }} />}
            {search && <SearchOverlay onClose={() => setSearch(false)} selected={selectedIds} toggle={toggle} hint={hint} label={label} />}
        </div>
    )
}

/** Tell the server someone used an external share (WhatsApp, copy link …) so it counts. Fire and forget. */
export function recordExternalShare(type, id, onShared) {
    axios.post('/api/share/external', { type, id }).then(r => onShared?.(r.data?.shares_count)).catch(() => {})
}

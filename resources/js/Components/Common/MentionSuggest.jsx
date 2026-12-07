import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RiCheckLine, RiCloseLine, RiSearchLine } from 'react-icons/ri'
import axios from 'axios'

/** Is the caret right after "@abc"? Returns { query, start } or null. */
export function detectMention(text, caret) {
    const before = String(text ?? '').slice(0, caret ?? String(text ?? '').length)
    const m = before.match(/(?:^|\s)@([A-Za-z0-9_.]{0,20})$/)
    return m ? { query: m[1], start: before.length - m[1].length - 1 } : null
}

/** Put the chosen @username into the text where the user was typing. */
export function applyMention(text, mention, username) {
    const end = mention.start + 1 + mention.query.length
    return `${text.slice(0, mention.start)}@${username} ${text.slice(end)}`
}

/** Several people at once: "@a @b @c " replaces the "@abc" being typed. */
export function applyMentions(text, mention, usernames) {
    const end = mention.start + 1 + mention.query.length
    return `${text.slice(0, mention.start)}${usernames.map(u => '@' + u).join(' ')} ${text.slice(end)}`
}

/**
 * Typing "@" opens this tag sheet straight away: a search box, people you follow first,
 * and you can tick as many people as you like, then tap "Tag".
 *   onPickMany(users)  – preferred (all ticked people at once)
 *   onPick(user)       – older callers: still works for one person
 */
export default function MentionSuggest({ query = '', onPick, onPickMany, onClose }) {
    const [q, setQ] = useState(query)
    const [users, setUsers] = useState([])
    const [loading, setLoading] = useState(true)
    const [picked, setPicked] = useState([])
    const input = useRef(null)

    useEffect(() => { input.current?.focus() }, [])
    useEffect(() => {
        let alive = true; setLoading(true)
        const t = setTimeout(() => {
            axios.get('/api/mentions/search', { params: { q } })
                .then(r => { if (alive) setUsers(r.data ?? []) })
                .catch(() => { if (alive) setUsers([]) })
                .finally(() => { if (alive) setLoading(false) })
        }, 150)
        return () => { alive = false; clearTimeout(t) }
    }, [q])

    const on = (u) => picked.some(x => x.id === u.id)
    const toggle = (u) => setPicked(p => on(u) ? p.filter(x => x.id !== u.id) : [...p, u])
    const done = () => {
        if (picked.length) { if (onPickMany) onPickMany(picked); else onPick?.(picked[0]) }
        onClose?.()
    }

    return createPortal(
        <>
            <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 4800, background: 'rgba(0,0,0,0.5)' }} />
            <div role="dialog" aria-label="Tag people" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 4801, maxWidth: 520, margin: '0 auto', height: 'min(70dvh, 560px)', display: 'flex', flexDirection: 'column', background: '#141414', borderRadius: '22px 22px 0 0', border: '1px solid rgba(255,255,255,0.08)', color: '#fff', animation: 'mnUp .25s cubic-bezier(.32,.72,0,1)' }}>
                <div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)', margin: '10px auto 8px' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 14px 10px' }}>
                    <span style={{ fontWeight: 800, fontSize: 15 }}>Tag people</span>
                    <button onClick={onClose} aria-label="Close" style={{ marginLeft: 'auto', width: 30, height: 30, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RiCloseLine size={18} /></button>
                </div>
                <div style={{ position: 'relative', padding: '0 14px 8px' }}>
                    <RiSearchLine size={16} style={{ position: 'absolute', left: 28, top: 13, opacity: 0.5 }} />
                    <input ref={input} value={q} onChange={e => setQ(e.target.value.replace(/^@/, ''))} placeholder="Search people" style={{ width: '100%', height: 42, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', padding: '0 16px 0 40px', fontSize: 16, outline: 'none', boxSizing: 'border-box' }} />
                </div>
                {picked.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, padding: '0 14px 8px', overflowX: 'auto', scrollbarWidth: 'none' }}>
                        {picked.map(u => <button key={u.id} onClick={() => toggle(u)} style={{ flexShrink: 0, padding: '5px 10px', borderRadius: 999, border: 'none', background: 'rgba(255,92,0,0.2)', color: '#ff8a4d', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>@{u.username} ✕</button>)}
                    </div>
                )}
                <div style={{ flex: 1, overflowY: 'auto', padding: '0 6px' }}>
                    {loading && !users.length && <p style={{ textAlign: 'center', opacity: 0.55, fontSize: 13, padding: 20 }}>Searching…</p>}
                    {!loading && !users.length && <p style={{ textAlign: 'center', opacity: 0.55, fontSize: 13, padding: 20 }}>{q ? 'Nobody found.' : 'Search for someone to tag.'}</p>}
                    {users.map(u => (
                        <button key={u.id} type="button" onClick={() => toggle(u)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '9px 10px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', color: '#fff' }}>
                            {u.avatar_url ? <img src={u.avatar_url} alt="" style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} /> : <span style={{ width: 42, height: 42, borderRadius: '50%', background: '#2a2a2a', flexShrink: 0 }} />}
                            <span style={{ flex: 1, minWidth: 0 }}>
                                <span style={{ display: 'block', fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name}</span>
                                <span style={{ display: 'block', fontSize: 12, opacity: 0.5 }}>@{u.username}</span>
                            </span>
                            <span style={{ width: 24, height: 24, borderRadius: '50%', border: on(u) ? 'none' : '2px solid rgba(255,255,255,0.3)', background: on(u) ? '#ff5c00' : 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{on(u) && <RiCheckLine size={16} />}</span>
                        </button>
                    ))}
                </div>
                <div style={{ padding: '10px 16px calc(env(safe-area-inset-bottom, 0px) + 14px)' }}>
                    <button onClick={done} disabled={!picked.length} style={{ width: '100%', height: 48, borderRadius: 999, border: 'none', background: picked.length ? '#ff5c00' : 'rgba(255,255,255,0.1)', color: picked.length ? '#fff' : 'rgba(255,255,255,0.4)', fontWeight: 800, fontSize: 15, cursor: picked.length ? 'pointer' : 'default' }}>
                        {picked.length ? `Tag ${picked.length} ${picked.length === 1 ? 'person' : 'people'}` : 'Select people to tag'}
                    </button>
                </div>
                <style>{`@keyframes mnUp{from{transform:translateY(100%)}to{transform:none}}`}</style>
            </div>
        </>, document.body)
}

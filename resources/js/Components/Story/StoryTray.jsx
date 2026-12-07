import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { usePage } from '@inertiajs/react'
import StoryRing from './StoryRing'
import StoryViewer from './StoryViewer'
import StoryCreator from './StoryCreator'

const first = (n = '') => (n.split(' ')[0] || '').slice(0, 9)

/** Row of story rings: you first (with a "+" if you have no story), then people you follow, unseen first. */
export default function StoryTray() {
    const { auth } = usePage().props
    const [rows, setRows] = useState(null)
    const [viewIdx, setViewIdx] = useState(null)
    const [creating, setCreating] = useState(false)
    const me = auth?.user

    const load = useCallback(() => { axios.get('/api/stories').then(r => setRows(r.data || [])).catch(() => setRows([])) }, [])
    useEffect(() => { if (me) load() }, [me?.id, load])
    useEffect(() => { window.addEventListener('flockr:stories-changed', load); return () => window.removeEventListener('flockr:stories-changed', load) }, [load])
    if (!me || rows === null) return null

    const mine = rows.find(r => r.is_me)
    const others = rows.filter(r => !r.is_me)
    if (!mine && others.length === 0 && !me) return null

    const queue = rows.map(r => ({ user: r.user, is_me: r.is_me }))
    const open = (r) => setViewIdx(rows.indexOf(r))

    return (
        <>
            <div style={{ display: 'flex', gap: 14, padding: '12px 16px 10px', overflowX: 'auto', scrollbarWidth: 'none', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, flexShrink: 0, width: 64 }}>
                    <StoryRing src={me.avatar_url} name={me.name} size={58}
                        status={mine ? { has_story: true, all_seen: mine.all_seen, ring_color: mine.ring_color } : null}
                        onOpen={() => mine && open(mine)} showPlus onPlus={() => setCreating(true)} />
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)' }}>Your story</span>
                </div>
                {others.map(r => (
                    <button key={r.user.id} onClick={() => open(r)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, flexShrink: 0, width: 64, background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                        <StoryRing src={r.user.avatar_url} name={r.user.name} size={58} status={{ has_story: true, all_seen: r.all_seen, ring_color: r.ring_color }} />
                        <span style={{ fontSize: 11, color: r.all_seen ? 'rgba(255,255,255,0.45)' : '#fff', whiteSpace: 'nowrap' }}>{first(r.user.name)}</span>
                    </button>
                ))}
            </div>
            {viewIdx !== null && <StoryViewer queue={queue} startIndex={viewIdx} onClose={() => { setViewIdx(null); load() }} onChanged={load} />}
            {creating && <StoryCreator onClose={() => setCreating(false)} onPosted={load} />}
        </>
    )
}

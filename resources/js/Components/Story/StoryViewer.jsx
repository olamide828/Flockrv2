import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { router } from '@inertiajs/react'
import { RiCloseLine, RiDeleteBinLine, RiEyeLine, RiMusic2Fill, RiShoppingBag3Fill, RiVolumeMuteFill, RiArrowRightUpLine, RiSendPlaneFill, RiShareForwardLine } from 'react-icons/ri'
import SoundInfoSheet from './SoundInfoSheet'
import { StoryTextLayer } from './useStoryText'
import SharePanel from '@/Components/Share/SharePanel'
import ConfirmModal from '@/Components/Community/ConfirmModal'

const DUR = 5000
const toDate = (d) => { if (!d) return new Date(NaN); const s = String(d); return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z') }
const ago = (d) => { const m = Math.max(1, Math.round((Date.now() - toDate(d).getTime()) / 60000)); if (!Number.isFinite(m)) return ''; return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago` }
const clock = (d) => { try { return toDate(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) } catch { return '' } }

/**
 * Full-screen story viewer for one person (or a queue of people).
 * queue: [{ user:{id,name,username,avatar_url}, is_me }]  – goes to the next person when one finishes.
 */
const clip = (t = '', n) => t.length > n ? t.slice(0, n).trimEnd() + '…' : t
const seeMoreBtn = { background: 'none', border: 'none', color: '#fff', fontWeight: 800, fontSize: 13, padding: '4px 0 0', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }

export default function StoryViewer({ queue, startIndex = 0, onClose, onChanged }) {
    const [ui, setUi] = useState(startIndex)          // index in queue
    const [stories, setStories] = useState(null)
    const [i, setI] = useState(0)
    const [progress, setProgress] = useState(0)
    const [paused, setPaused] = useState(false)
    const [pill, setPill] = useState(false)
    const [soundOpen, setSoundOpen] = useState(false)
    const [tagsOpen, setTagsOpen] = useState(false)
    const [viewers, setViewers] = useState(null)
    const [muted, setMuted] = useState(false)
    const [videoDur, setVideoDur] = useState(null)
    const [ready, setReady] = useState(false)          // false while the picture / video is still loading: the bar waits
    const [reply, setReply] = useState('')
    const [replyNote, setReplyNote] = useState('')
    const [replyFocus, setReplyFocus] = useState(false)
    const [confirmDel, setConfirmDel] = useState(false)
    const [shareOpen, setShareOpen] = useState(false)
    const [more, setMore] = useState(false)           // caption expanded ("See more")
    const audioRef = useRef(null)
    const vidRef = useRef(null)
    const holdTimer = useRef(null)
    const held = useRef(false)

    const person = queue[ui]
    const user = person?.user
    const s = stories?.[i]
    const frozen = paused || soundOpen || tagsOpen || !!viewers || replyFocus || shareOpen || confirmDel || more || pill || !ready

    const nextPerson = useCallback(() => { if (ui + 1 < queue.length) { setUi(ui + 1) } else { setTimeout(onClose, 350) } }, [ui, queue.length, onClose])
    const next = useCallback(() => { if (stories && i + 1 < stories.length) setI(i + 1); else nextPerson() }, [stories, i, nextPerson])
    const prev = useCallback(() => { if (i > 0) setI(i - 1); else if (ui > 0) setUi(ui - 1); else setProgress(0) }, [i, ui])

    useEffect(() => { setMore(false) }, [i, ui])

    // load a person's stories
    useEffect(() => {
        let alive = true
        setStories(null); setI(0); setProgress(0)
        axios.get(`/api/stories/user/${user.id}`).then(r => {
            if (!alive) return
            const list = r.data || []
            if (!list.length) { nextPerson(); return }
            // start at the first unseen one
            const firstUnseen = list.findIndex(x => !x.viewed)
            setStories(list); setI(firstUnseen > 0 && !person.is_me ? firstUnseen : 0)
        }).catch(() => alive && nextPerson())
        return () => { alive = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ui])

    // on each story: reset, mark viewed, music
    useEffect(() => {
        if (!s) return
        setProgress(0); setPill(false); setVideoDur(null); setReply(''); setReplyNote('')
        setReady(s.kind === 'text')
        axios.post(`/api/stories/${s.id}/view`).catch(() => {})     // my own views grey out my ring too
        try { audioRef.current?.pause() } catch {}
        audioRef.current = null
        if (s.sound?.url) {
            try { const a = new Audio(s.sound.url); a.loop = true; a.muted = muted; audioRef.current = a; a.play().catch(() => {}) } catch {}
        }
        return () => { try { audioRef.current?.pause() } catch {} }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [s?.id])

    useEffect(() => { try { if (audioRef.current) audioRef.current.muted = muted } catch {} }, [muted])
    useEffect(() => {
        try { const a = audioRef.current; if (!a) return; frozen ? a.pause() : a.play().catch(() => {}) } catch {}
        try { const v = vidRef.current; if (!v) return; (frozen && ready) ? v.pause() : v.play().catch(() => {}) } catch {}
    }, [frozen, ready, s?.id])

    // timer
    useEffect(() => {
        if (!s || frozen) return
        const total = s.media_type === 'video' ? ((videoDur || 8) * 1000) : DUR
        let last = performance.now(), raf
        const tick = (now) => {
            const dt = now - last; last = now
            setProgress(p => {
                const np = p + dt / total
                if (np >= 1) { cancelAnimationFrame(raf); setTimeout(next, 0); return 1 }
                return np
            })
            raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    }, [s?.id, frozen, videoDur, next])

    // lock body scroll
    useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o } }, [])

    const startY = useRef(0)
    const pillAt = useRef(0)
    const down = (e) => {
        held.current = false; startY.current = e.clientY
        try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch {}
        holdTimer.current = setTimeout(() => { held.current = true; setPaused(true) }, 220)
    }
    const release = () => { clearTimeout(holdTimer.current); held.current = false; setPaused(false) }
    const up = (e) => {
        clearTimeout(holdTimer.current)
        const dy = e.clientY - startY.current
        if (dy < -70) { held.current = false; setPaused(false); if (person.is_me && s) openViewers(); return }      // swipe up → who viewed
        if (held.current) { setPaused(false); held.current = false; return }
        const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width
        if (x < 0.3) prev()
        else if (x > 0.7) next()
        else if (s?.shared && s.shared.type !== 'gone') setPill(v => { if (!v) pillAt.current = Date.now(); return !v })
        else next()
    }

    const del = async () => {
        if (!s) return
        setConfirmDel(false)
        try { await axios.delete(`/api/stories/${s.id}`); onChanged?.(); const left = stories.filter(x => x.id !== s.id); if (!left.length) onClose(); else { setStories(left); setI(Math.min(i, left.length - 1)) } } catch {}
    }
    const openViewers = async () => { setViewers([]); try { const r = await axios.get(`/api/stories/${s.id}/viewers`); setViewers(r.data || []) } catch {} }
    const go = (url) => { onClose(); router.visit(url) }

    const bg = s?.kind === 'text' ? (s.bg_color || '#ff5c00') : s?.kind === 'post_ref' ? 'linear-gradient(160deg,#ff5c00,#7c3aed)' : '#000'

    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 4200, background: '#000', color: '#fff', touchAction: 'manipulation' }}>
            <div style={{ position: 'absolute', inset: 0, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {s?.kind === 'text' && !(s.overlays?.length > 0) && (
                    <div style={{ maxHeight: '70%', overflowY: more ? 'auto' : 'hidden', padding: 32, textAlign: 'center', pointerEvents: more ? 'auto' : undefined }} onClick={e => { if (more) e.stopPropagation() }}>
                        <p style={{ margin: 0, fontSize: (s.caption || '').length > 140 ? 22 : 28, fontWeight: 800, lineHeight: 1.3, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{more ? s.caption : clip(s.caption, 220)}</p>
                        {(s.caption || '').length > 220 && <button onClick={e => { e.stopPropagation(); setMore(m => !m) }} style={seeMoreBtn}>{more ? 'See less' : 'See more'}</button>}
                    </div>
                )}
                {s && (s.kind === 'photo') && <img key={s.id} src={s.media_url} alt="" onLoad={() => setReady(true)} onError={() => setReady(true)} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />}
                {s && (s.kind === 'video') && <video ref={vidRef} key={s.id} src={s.media_url} autoPlay playsInline muted={!!s.sound || muted} onLoadedMetadata={e => setVideoDur(e.currentTarget.duration || 8)} onPlaying={() => setReady(true)} onCanPlay={() => setReady(true)} onWaiting={() => setReady(false)} onError={() => setReady(true)} style={{ maxWidth: '100%', maxHeight: '100%' }} />}
                {s && s.kind === 'video_ref' && s.shared?.type === 'video' && (
                    <>
                        {s.shared.thumbnail && <img aria-hidden src={s.shared.thumbnail} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(.55)', transform: 'scale(1.15)' }} />}
                        <img key={s.id} src={s.shared.thumbnail} alt="" onLoad={() => setReady(true)} onError={() => setReady(true)} style={{ position: 'relative', maxWidth: '88%', maxHeight: '68%', objectFit: 'contain', borderRadius: 18, boxShadow: '0 12px 40px rgba(0,0,0,.5)' }} />
                        {s.shared.owner?.username && <span style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 170px)', textAlign: 'center', fontWeight: 800, fontSize: 15, textShadow: '0 1px 6px rgba(0,0,0,.8)' }}>@{s.shared.owner.username}</span>}
                    </>
                )}
                {s && s.kind === 'post_ref' && s.shared?.type === 'post' && (
                    <div style={{ width: 'min(92%, 420px)', background: '#fff', color: '#111', borderRadius: 18, padding: 18, maxHeight: '70%', overflow: 'hidden' }}>
                        <strong style={{ fontSize: 14 }}>{s.shared.owner?.name}{s.shared.owner?.username ? <span style={{ fontWeight: 500, color: '#777' }}> @{s.shared.owner.username}</span> : null}</strong>
                        <p style={{ margin: '8px 0 0', fontSize: 16, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{s.shared.content}</p>
                        {s.shared.media?.[0]?.url && <img src={s.shared.media[0].url} alt="" style={{ width: '100%', borderRadius: 12, marginTop: 10, maxHeight: 260, objectFit: 'cover' }} />}
                    </div>
                )}
                {s?.shared?.type === 'gone' && <GoneReady onReady={() => setReady(true)} />}
                {s && s.kind === 'post_ref' && s.shared?.type === 'post' && <GoneReady onReady={() => setReady(true)} silent />}
                {!s && <p style={{ opacity: 0.6 }}>Loading…</p>}
                {s?.overlays?.length > 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: 'calc(env(safe-area-inset-top) + 78px)', bottom: 120, overflow: 'hidden', pointerEvents: 'none' }}><StoryTextLayer overlays={s.overlays} /></div>}
            </div>
            {s && !ready && <div style={{ position: 'absolute', left: '50%', top: '50%', width: 34, height: 34, marginLeft: -17, marginTop: -17, borderRadius: '50%', border: '3px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', animation: 'storySpin .8s linear infinite', pointerEvents: 'none' }} />}

            {/* tap zones */}
            <div onPointerDown={down} onPointerUp={up} onPointerCancel={release} onContextMenu={e => e.preventDefault()} style={{ position: 'absolute', inset: 0, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }} />

            {/* top: bars + header */}
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: 'max(10px, env(safe-area-inset-top)) 12px 24px', background: 'linear-gradient(rgba(0,0,0,0.55), transparent)', pointerEvents: 'none' }}>
                <div style={{ display: 'flex', gap: 4 }}>
                    {(stories || []).map((x, k) => (
                        <div key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', background: '#fff', width: `${k < i ? 100 : k === i ? Math.min(100, progress * 100) : 0}%` }} />
                        </div>
                    ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, pointerEvents: 'auto' }}>
                    {user?.avatar_url && <img src={user.avatar_url} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{person.is_me ? 'Your story' : user?.name}</div>
                        {s && <div style={{ fontSize: 12, opacity: 0.7 }}>{ago(s.created_at)} · {clock(s.created_at)}</div>}
                    </div>
                    {s?.sound && (
                        <button onClick={() => setSoundOpen(true)} aria-label={`Music: ${s.sound.title}`} style={{ position: 'relative', width: 38, height: 38, borderRadius: 10, border: '1.5px solid rgba(255,255,255,0.55)', padding: 0, cursor: 'pointer', flexShrink: 0, background: s.sound.cover_url ? '#222' : (s.bg_color || 'linear-gradient(135deg,#ff5c00,#7c3aed)'), overflow: 'visible' }}>
                            {s.sound.cover_url && <img src={s.sound.cover_url} alt="" style={{ width: '100%', height: '100%', borderRadius: 8.5, objectFit: 'cover', display: 'block' }} />}
                            <span style={{ position: 'absolute', right: -5, bottom: -5, width: 17, height: 17, borderRadius: '50%', background: '#000', border: '1.5px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>{muted ? <RiVolumeMuteFill size={9} /> : <RiMusic2Fill size={10} />}</span>
                        </button>
                    )}
                    {person.is_me && s && <button onClick={() => setShareOpen(true)} aria-label="Share story" style={iconBtn}><RiShareForwardLine size={18} /></button>}
                    {person.is_me && s && <button onClick={() => setConfirmDel(true)} aria-label="Delete story" style={iconBtn}><RiDeleteBinLine size={18} /></button>}
                    <button onClick={onClose} aria-label="Close" style={iconBtn}><RiCloseLine size={22} /></button>
                </div>
            </div>

            {/* caption on photo/video */}
            {s && (s.kind === 'photo' || s.kind === 'video') && s.caption && (
                <div onClick={e => e.stopPropagation()} style={{ position: 'absolute', left: 16, right: 16, bottom: 150, maxHeight: more ? '55%' : undefined, overflowY: more ? 'auto' : 'hidden', textAlign: 'center', textShadow: '0 1px 6px rgba(0,0,0,0.8)', background: more ? 'rgba(0,0,0,0.55)' : 'none', borderRadius: 14, padding: more ? 12 : 0 }}>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 600, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', pointerEvents: 'none' }}>{more ? s.caption : clip(s.caption, 140)}</p>
                    {s.caption.length > 140 && <button onClick={() => setMore(m => !m)} style={seeMoreBtn}>{more ? 'See less' : 'See more'}</button>}
                </div>
            )}

            {/* centre-tap pill → original post */}
            {pill && s?.shared && s.shared.type !== 'gone' && (
                <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 6 }}>
                    <button onClick={() => { if (Date.now() - pillAt.current < 500) return; go(s.shared.url) }} style={{ pointerEvents: 'auto', transform: 'translateY(-50%)', animation: 'storyPillPop .28s cubic-bezier(.2,1.4,.4,1)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: 'auto', minWidth: 0, height: 46, padding: '0 22px', borderRadius: 999, border: 'none', background: '#fff', color: '#000', fontFamily: 'inherit', fontWeight: 800, fontSize: 15, lineHeight: '46px', letterSpacing: 0, whiteSpace: 'nowrap', cursor: 'pointer', boxShadow: '0 8px 30px rgba(0,0,0,0.5)' }}>
                        <span style={{ display: 'block', whiteSpace: 'nowrap', lineHeight: 1 }}>{s.shared.type === 'video' ? 'Watch the full video' : 'Open this post'}</span>
                        <RiArrowRightUpLine size={18} style={{ display: 'block', flexShrink: 0 }} />
                    </button>
                </div>
            )}
            <style>{`@keyframes storyPillPop{from{opacity:0;transform:translateY(-30%) scale(.7)}to{opacity:1;transform:translateY(-50%) scale(1)}} @keyframes storySpin{to{transform:rotate(360deg)}}`}</style>

            {/* bottom: music chip, products, viewers */}
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '40px 14px calc(env(safe-area-inset-bottom) + 14px)', background: 'linear-gradient(transparent, rgba(0,0,0,0.6))', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {s?.products?.length > 0 && (
                    <button onClick={() => setTagsOpen(true)} style={{ ...chipBtn, background: '#ff5c00' }}><RiShoppingBag3Fill size={16} /> {s.products.length === 1 ? '1 product' : `${s.products.length} products`}</button>
                )}
                <span style={{ flex: 1 }} />
                {person.is_me && s && <button onClick={openViewers} style={chipBtn}><RiEyeLine size={16} /> {s.views_count ?? 0}</button>}
            </div>

            {!person.is_me && s && (
                <form onSubmit={async (e) => { e.preventDefault(); const t = reply.trim(); if (!t) return; try { await axios.post(`/api/stories/${s.id}/reply`, { body: t }); setReply(''); setReplyNote('Reply sent'); } catch (er) { setReplyNote(er.response?.data?.message || "Can't send that reply.") } setTimeout(() => setReplyNote(''), 2500) }}
                    style={{ position: 'absolute', left: 12, right: 12, bottom: 'calc(env(safe-area-inset-bottom) + 66px)', display: 'flex', gap: 8, zIndex: 8 }}>
                    <input value={reply} onChange={e => setReply(e.target.value)} onFocus={() => setReplyFocus(true)} onBlur={() => setReplyFocus(false)} maxLength={500} placeholder={`Reply to ${user?.name?.split(' ')[0] || 'story'}…`}
                        style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 999, border: '1px solid rgba(255,255,255,0.35)', background: 'rgba(0,0,0,0.35)', color: '#fff', padding: '0 18px', fontSize: 16, outline: 'none', backdropFilter: 'blur(8px)' }} />
                    {reply.trim() && <button type="submit" aria-label="Send reply" style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: '#ff5c00', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}><RiSendPlaneFill size={20} /></button>}
                </form>
            )}
            {replyNote && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 118px)', textAlign: 'center', zIndex: 9, pointerEvents: 'none' }}><span style={{ background: 'rgba(0,0,0,0.7)', padding: '8px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700 }}>{replyNote}</span></div>}

            {shareOpen && s && createPortal(
                <>
                    <div onClick={() => setShareOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 4290, background: 'rgba(0,0,0,0.6)' }} />
                    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 4300, background: '#141414', color: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 0 calc(env(safe-area-inset-bottom) + 16px)' }}>
                        <strong style={{ display: 'block', margin: '0 18px 12px' }}>Send your story to</strong>
                        <SharePanel type="story" id={s.id} />
                    </div>
                </>, document.body)}
            {confirmDel && <ConfirmModal title="Delete this story?" message="It will disappear for everyone." confirmLabel="Delete" cancelLabel="Cancel" danger onConfirm={del} onClose={() => setConfirmDel(false)} />}

            {soundOpen && s?.sound && <SoundInfoSheet sound={s.sound} muted={muted} onToggleMute={() => setMuted(m => !m)} onSaved={(v) => setStories(list => list && list.map((x, k) => k === i ? { ...x, sound: { ...x.sound, is_saved: v } } : x))} onClose={() => setSoundOpen(false)} />}

            {tagsOpen && s?.products && createPortal(
                <>
                    <div onClick={() => setTagsOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 4290, background: 'rgba(0,0,0,0.6)' }} />
                    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 4300, background: '#141414', color: '#fff', borderRadius: '22px 22px 0 0', padding: '16px 14px calc(env(safe-area-inset-bottom) + 16px)' }}>
                        <strong style={{ display: 'block', margin: '0 4px 10px' }}>Products in this story</strong>
                        {s.products.map(p => (
                            <button key={p.id} onClick={() => go(p.url)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: 8, border: 'none', background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer', borderRadius: 12 }}>
                                {p.image ? <img src={p.image} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: 'cover' }} /> : <span style={{ width: 56, height: 56, borderRadius: 12, background: '#222' }} />}
                                <span style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ display: 'block', fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                                    <span style={{ display: 'block', color: '#ff8a4c', fontWeight: 800, fontSize: 14 }}>₦{Number(p.price || 0).toLocaleString()}</span>
                                </span>
                                <RiArrowRightUpLine size={20} style={{ opacity: 0.6 }} />
                            </button>
                        ))}
                    </div>
                </>, document.body)}

            {viewers && createPortal(
                <>
                    <div onClick={() => setViewers(null)} style={{ position: 'fixed', inset: 0, zIndex: 4290, background: 'rgba(0,0,0,0.6)' }} />
                    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 4300, background: '#141414', color: '#fff', borderRadius: '22px 22px 0 0', padding: 16, maxHeight: '65vh', overflowY: 'auto' }}>
                        <strong>Viewed by {viewers.length}</strong>
                        {viewers.length === 0 && <p style={{ opacity: 0.6, fontSize: 13 }}>No views yet.</p>}
                        {viewers.map(v => (
                            <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
                                {v.avatar_url ? <img src={v.avatar_url} alt="" style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover' }} /> : <span style={{ width: 38, height: 38, borderRadius: '50%', background: '#222' }} />}
                                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 14 }}>{v.name}</div><div style={{ fontSize: 12, opacity: 0.6 }}>@{v.username}</div></div><div style={{ fontSize: 12, opacity: 0.55, whiteSpace: 'nowrap' }}>{ago(v.at)}</div>
                            </div>
                        ))}
                    </div>
                </>, document.body)}
        </div>,
        document.body
    )
}
const iconBtn = { width: 36, height: 36, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.35)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0 }
const chipBtn = { height: 38, padding: '0 14px', borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.18)', backdropFilter: 'blur(8px)', color: '#fff', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }

/** Placeholder that just flips the story to "ready" (text cards and gone items have nothing to load). */
function GoneReady({ onReady, silent }) {
    useEffect(() => { onReady() }, [])
    return silent ? null : <p style={{ opacity: 0.7 }}>This post is no longer available.</p>
}

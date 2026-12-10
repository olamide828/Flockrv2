import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import EmojiSheet from './EmojiSheet'
import { RiReplyLine, RiFileCopyLine, RiEdit2Line, RiDeleteBinLine, RiAddLine } from 'react-icons/ri'

/** Plain copy of an element's box plus the element itself, so the menu can show the pressed message. */
export const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height, node: el } }

export const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏']

/** [{emoji, user_id}] -> [{emoji, count, mine}] sorted by count */
export function groupReactions(reactions = [], myId) {
    const map = new Map()
    for (const r of reactions) {
        const g = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false }
        g.count += 1
        if (r.user_id === myId) g.mine = true
        map.set(r.emoji, g)
    }
    return [...map.values()].sort((a, b) => b.count - a.count)
}

/** Replace my reaction locally (same emoji = remove). Mirrors what the server does. */
export function toggleMyReaction(reactions = [], myId, emoji) {
    const mine = reactions.find(r => r.user_id === myId)
    const rest = reactions.filter(r => r.user_id !== myId)
    return mine?.emoji === emoji ? rest : [...rest, { emoji, user_id: myId }]
}

/** Small pills under a bubble, e.g. 👍 2  ❤️ */
export function ReactionChips({ reactions, myId, mine, onToggle, onOpen }) {
    const groups = groupReactions(reactions, myId)
    if (!groups.length) return null
    return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: -6, justifyContent: mine ? 'flex-end' : 'flex-start', position: 'relative', zIndex: 1 }}>
            {groups.map(g => (
                <button key={g.emoji} type="button" onClick={(e) => { e.stopPropagation(); if (onOpen) onOpen(); else onToggle?.(g.emoji) }}
                    onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 22, padding: '0 7px', borderRadius: 999, cursor: 'pointer', lineHeight: 1, fontSize: 12, color: '#fff',
                        background: g.mine ? 'rgba(255,107,53,0.30)' : 'rgba(30,30,32,0.85)', border: g.mine ? '1px solid rgba(255,140,90,0.7)' : '1px solid rgba(255,255,255,0.14)',
                        backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}>
                    <span style={{ fontSize: 13 }}>{g.emoji}</span>{g.count > 1 && <span style={{ fontSize: 11, fontWeight: 700 }}>{g.count}</span>}
                </button>
            ))}
        </div>
    )
}

/**
 * WhatsApp-style long-press menu: a pill of emojis above a small card of actions, floating next to the message.
 * `rect` = the pressed bubble's getBoundingClientRect(). Items that do not apply are simply not shown.
 */
export default function MessageActionMenu({ msg, rect, mine, myReaction, canReply = true, canCopy, canEdit, canDelete, onReact, onReply, onCopy, onEdit, onDelete, onClose }) {
    const [more, setMore] = useState(false)
    // The finger that did the long press is still lifting when the menu appears; that lift (and Android's
    // contextmenu event) must NOT count as 'tap outside', or the menu vanishes instantly.
    const openedAt = useRef(Date.now())
    const outside = () => { if (Date.now() - openedAt.current > 600) onClose() }
    const cardRef = useRef(null)
    const [pos, setPos] = useState({ top: 0, left: 0, ready: false })

    const items = useMemo(() => [
        canReply && { key: 'reply', label: 'Reply', Icon: RiReplyLine, run: onReply },
        canCopy && { key: 'copy', label: 'Copy', Icon: RiFileCopyLine, run: onCopy },
        canEdit && { key: 'edit', label: 'Edit', Icon: RiEdit2Line, run: onEdit },
        canDelete && { key: 'delete', label: 'Delete', Icon: RiDeleteBinLine, run: onDelete, danger: true },
    ].filter(Boolean), [canReply, canCopy, canEdit, canDelete, onReply, onCopy, onEdit, onDelete])

    // Layout like WhatsApp / iMessage: emoji pill above, the message itself (unblurred) in the middle, actions below
    const pillRef = useRef(null)
    const msgRef = useRef(null)
    const [lay, setLay] = useState({ ready: false, pillTop: 0, msgTop: 0, left: 0, cardTop: 0, msgMax: 0 })
    useLayoutEffect(() => {
        const vw = window.innerWidth, vh = window.innerHeight
        const r = rect ?? { top: vh / 2, bottom: vh / 2, left: vw / 2, right: vw / 2, width: 0, height: 0 }
        const pillH = pillRef.current?.offsetHeight ?? 50, pillW = pillRef.current?.offsetWidth ?? 280
        const cardH = cardRef.current?.offsetHeight ?? 0, cardW = cardRef.current?.offsetWidth ?? 210
        const msgMax = Math.max(80, vh - pillH - cardH - 16 * 2 - 24)
        const msgH = Math.min(r.height || 0, msgMax)
        let top = r.top
        const total = pillH + 8 + msgH + 8 + cardH
        if (top - pillH - 8 < 12) top = pillH + 8 + 12
        if (top - pillH - 8 + total > vh - 12) top = Math.max(pillH + 8 + 12, vh - 12 - cardH - 8 - msgH)
        const left = Math.max(12, Math.min(mine ? r.right - Math.max(pillW, cardW, r.width) : r.left, vw - Math.max(pillW, cardW, r.width) - 12))
        setLay({ ready: true, pillTop: top - pillH - 8, msgTop: top, cardTop: top + msgH + 8, left, msgMax, msgLeft: r.left, pillW, cardW })
    }, [rect, mine, more, items.length])

    // put a live copy of the pressed message in the middle
    useLayoutEffect(() => {
        const host = msgRef.current, src = rect?.node
        if (!host || !src) return undefined
        host.innerHTML = ''
        const c = src.cloneNode(true)
        c.style.margin = '0'; c.style.transform = 'none'; c.style.pointerEvents = 'none'; c.style.maxWidth = '100%'
        host.appendChild(c)
        return () => { host.innerHTML = '' }
    }, [rect, lay.ready])

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        const prev = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
    }, [onClose])

    const run = (fn) => () => { onClose(); fn?.(msg) }

    const emojiPill = (
        <div ref={pillRef} style={{ position: 'fixed', top: lay.pillTop, left: lay.left, opacity: lay.ready ? 1 : 0, transition: 'opacity .12s', background: 'rgba(32,32,36,0.94)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 999, padding: '6px 8px', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                {QUICK_EMOJIS.map(e => (
                    <button key={e} type="button" onClick={run(() => onReact?.(e))} aria-label={`React ${e}`}
                        style={{ width: 38, height: 38, borderRadius: '50%', border: 'none', cursor: 'pointer', fontSize: 24, lineHeight: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: myReaction === e ? 'rgba(255,255,255,0.18)' : 'transparent' }}>
                        {e}
                    </button>
                ))}
                <button type="button" onClick={() => setMore(m => !m)} aria-label="More emojis"
                    style={{ width: 34, height: 34, marginLeft: 2, borderRadius: '50%', border: 'none', cursor: 'pointer', background: 'rgba(255,255,255,0.12)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <RiAddLine size={20} style={{ display: 'block' }} />
                </button>
            </div>
        </div>
    )

    return createPortal(
        <div onClick={outside} onContextMenu={e => { e.preventDefault(); outside() }}
            style={{ position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}>
            {emojiPill}
            {/* the message itself, kept where it was */}
            <div ref={msgRef} onClick={e => e.stopPropagation()} style={{ position: 'fixed', top: lay.msgTop, left: Math.max(12, Math.min(lay.msgLeft ?? 12, window.innerWidth - (rect?.width || 0) - 12)), width: rect?.width || undefined, maxHeight: lay.msgMax, overflow: 'hidden', opacity: lay.ready ? 1 : 0, borderRadius: 18 }} />
            {items.length > 0 && (
                <div ref={cardRef} onClick={e => e.stopPropagation()}
                    style={{ position: 'fixed', top: lay.cardTop, left: lay.left, opacity: lay.ready ? 1 : 0, transition: 'opacity .12s', minWidth: 210, background: 'rgba(32,32,36,0.94)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 18, overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
                    {items.map((it, i) => (
                        <button key={it.key} type="button" onClick={run(it.run)}
                            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '13px 16px', background: 'none', border: 'none', borderTop: i ? '1px solid rgba(255,255,255,0.08)' : 'none', cursor: 'pointer', color: it.danger ? '#ff6b6b' : '#fff', fontSize: 15, fontWeight: 500, textAlign: 'left' }}>
                            <span>{it.label}</span>
                            <it.Icon size={18} style={{ display: 'block', flexShrink: 0 }} />
                        </button>
                    ))}
                </div>
            )}
            {more && <EmojiSheet onClose={() => setMore(false)} onPick={(e) => { onClose(); onReact?.(e) }} />}
        </div>,
        document.body
    )
}


/**
 * Bottom sheet opened by tapping a reaction chip (tapping never removes it by accident any more).
 *  • DM  (people = {id: name}): each reaction with who picked it.
 *  • Room (anonymous): only the emojis, most-picked first with their counts — no user info.
 * Your own reaction can be removed from here.
 */
export function ReactionSheet({ reactions = [], myId, anonymous = false, people = {}, onRemoveMine, onClose }) {
    const groups = groupReactions(reactions, myId)
    const mine = reactions.find(r => r.user_id === myId)
    return createPortal(
        <>
            <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 5200, background: 'rgba(0,0,0,0.55)' }} />
            <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 5201, maxWidth: 480, margin: '0 auto', background: '#141414', borderRadius: '22px 22px 0 0', border: '1px solid rgba(255,255,255,0.08)', padding: '10px 16px calc(18px + env(safe-area-inset-bottom,0px))', maxHeight: '70vh', overflowY: 'auto', animation: 'rxUp .25s cubic-bezier(.32,.72,0,1)' }}>
                <div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)', margin: '0 auto 12px' }} />
                <div style={{ color: '#fff', fontWeight: 800, fontSize: 15, marginBottom: 10 }}>Reactions · {reactions.length}</div>
                {anonymous ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {groups.map(g => (
                            <div key={g.emoji} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: g.mine ? 'rgba(255,107,53,0.2)' : 'rgba(255,255,255,0.07)', border: g.mine ? '1px solid rgba(255,140,90,0.6)' : '1px solid rgba(255,255,255,0.1)' }}>
                                <span style={{ fontSize: 22 }}>{g.emoji}</span><span style={{ color: '#fff', fontWeight: 800, fontSize: 14 }}>{g.count}</span>
                            </div>
                        ))}
                    </div>
                ) : (
                    reactions.map((r, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 2px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                            <span style={{ fontSize: 24 }}>{r.emoji}</span>
                            <span style={{ flex: 1, color: '#fff', fontSize: 14, fontWeight: 600 }}>{r.user_id === myId ? 'You' : (people[r.user_id] ?? 'Them')}</span>
                        </div>
                    ))
                )}
                {mine && (
                    <button type="button" onClick={() => { onRemoveMine?.(mine.emoji); onClose() }} style={{ marginTop: 14, width: '100%', padding: '12px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.06)', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>
                        Remove my {mine.emoji}
                    </button>
                )}
                <style>{`@keyframes rxUp{from{transform:translateY(100%)}to{transform:none}}`}</style>
            </div>
        </>, document.body)
}

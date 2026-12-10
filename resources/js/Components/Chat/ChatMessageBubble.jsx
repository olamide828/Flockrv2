import { useRef, useState } from 'react'
import RoomMediaPlayer from '@/Components/Community/RoomMediaPlayer'
import ProductCard from '@/Components/Product/ProductCard'
import { RiRestartLine, RiPlayCircleFill, RiArticleLine, RiMusic2Fill, RiTeamFill, RiShoppingBag3Line, RiChat3Line, RiHistoryLine } from 'react-icons/ri'

const KIND = { video: 'video', post: 'post', product: 'product', profile: 'profile', room: 'room', sound: 'sound', comment: 'comment', story: 'story' }
const ratioOf = (t) => t === 'video' ? '9 / 12' : t === 'story' ? '9 / 13' : (t === 'profile' || t === 'sound') ? '1 / 1' : t === 'room' ? '16 / 7' : t === 'product' ? '1 / 1' : '16 / 10'
const FallbackIcon = ({ t }) => t === 'sound' ? <RiMusic2Fill size={40} /> : t === 'room' ? <RiTeamFill size={40} /> : t === 'product' ? <RiShoppingBag3Line size={40} /> : t === 'comment' ? <RiChat3Line size={40} /> : t === 'story' ? <RiHistoryLine size={40} /> : <RiArticleLine size={40} />
import { router } from '@inertiajs/react'
import AudioBubble from '@/Components/Chat/AudioBubble'
import Ticks, { tickState } from '@/Components/Chat/Ticks'
import { ReactionChips, ReactionSheet, rectOf } from '@/Components/Chat/MessageActionMenu'
import MentionText from '@/Components/Common/MentionText'
import { bubbleBox } from '@/lib/bubbleStyles'

function highlightText(text, q, current) {
    const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return String(text).split(new RegExp(`(${esc})`, 'ig')).map((part, i) =>
        part.toLowerCase() === q.toLowerCase()
            ? <mark key={i} style={{ background: current ? '#FACC15' : 'rgba(250,204,21,0.55)', color: '#111', borderRadius: 4, padding: '0 2px' }}>{part}</mark>
            : part)
}

function renderMessageBody(text) {
    return <MentionText text={text} linkStyle={{ fontWeight: 700 }} />
}

/** Small red round icon next to a message that failed to send. Tap to send it again. */
export function RetryIcon({ onRetry }) {
    return (
        <button type="button" onClick={(e) => { e.stopPropagation(); onRetry() }} onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}
            aria-label="Message not sent. Tap to retry" title="Not sent. Tap to retry"
            style={{ flex: '0 0 28px', width: 28, height: 28, minWidth: 28, padding: 0, borderRadius: '50%', border: '1px solid rgba(239,68,68,0.55)', background: 'rgba(239,68,68,0.18)', color: '#f87171', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', cursor: 'pointer', lineHeight: 0 }}>
            <RiRestartLine size={15} />
        </button>
    )
}

export default function ChatMessageBubble({ msg, mine, showName, showAv, avatarUser, fmtTime, onOpenLightbox, onPressAction, onRetry, myId, showTicks = true, conversationId, bubbleId = 'classic', query = '', matchCurrent = false }) {
    const [rxOpen, setRxOpen] = useState(false)
    const bodyNode = (t) => query.trim() ? highlightText(t, query.trim(), matchCurrent) : renderMessageBody(t)
    const swipeRef = useRef({})
    const pressTimer = useRef(null)
    const contentRef = useRef(null)
    const startPt = useRef({ x: 0, y: 0 })

    const onTouchStart = (e) => { swipeRef.current = { startX: e.touches[0].clientX, el: e.currentTarget }; startPt.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
    const onTouchMove = (e) => {
        // a scroll or a swipe cancels the long-press
        if (Math.abs(e.touches[0].clientX - startPt.current.x) > 8 || Math.abs(e.touches[0].clientY - startPt.current.y) > 8) clearTimeout(pressTimer.current)
        const dx = e.touches[0].clientX - (swipeRef.current.startX ?? 0)
        if (dx > 0) {
            const el = swipeRef.current.el
            if (el) el.style.transform = `translateX(${Math.min(dx * 0.5, 60)}px)`
        }
    }
    const onTouchEnd = (e) => {
        const dx = e.changedTouches[0].clientX - (swipeRef.current.startX ?? 0)
        const el = swipeRef.current.el
        if (el) el.style.transform = 'translateX(0)'
        if (dx > 50 && !msg.is_deleted) onPressAction('reply', msg)
        swipeRef.current = {}
    }
    const openMenu = () => {
        const rect = rectOf(contentRef.current ?? null)
        if (rect) onPressAction('menu', msg, rect)
    }
    const onPressStart = () => {
        if (msg.is_deleted || msg._optimistic) return
        clearTimeout(pressTimer.current)
        pressTimer.current = setTimeout(() => { navigator.vibrate?.(8); openMenu() }, 420)
    }
    const onPressEnd = () => clearTimeout(pressTimer.current)

    return (
        <div
            onTouchStart={e => { onTouchStart(e); onPressStart(e) }}
            onTouchMove={onTouchMove}
            onTouchEnd={e => { onTouchEnd(e); onPressEnd() }}
            onMouseDown={onPressStart}
            onMouseUp={onPressEnd}
            onMouseLeave={onPressEnd}
            onContextMenu={(e) => { e.preventDefault(); if (!msg.is_deleted && !msg._optimistic) openMenu() }}
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none',  display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', padding: `${showAv ? 8 : 2}px 12px 2px`, alignItems: 'flex-end', gap: 8, opacity: msg._optimistic && !msg._failed ? 0.6 : 1, transition: 'transform 0.15s ease', userSelect: 'none' }}
        >
            {!mine && (
                <div style={{ width: 32, flexShrink: 0, alignSelf: 'flex-end' }}>
                    {showAv && (avatarUser?.avatar_url
                        ? <img src={avatarUser.avatar_url} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />
                        : <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#333' }} />
                    )}
                </div>
            )}

            {mine && msg._failed && onRetry && <RetryIcon onRetry={onRetry} />}

            <div ref={contentRef} style={{ maxWidth: '72%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start', gap: 2 }}>
                {msg.reply_to && !msg.is_deleted && (
                    <div style={{ padding: '5px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', borderLeft: '2px solid #FF6B35', maxWidth: '100%', marginBottom: 2 }}>
                        <p style={{ margin: 0, color: '#FF6B35', fontSize: 10, fontWeight: 700 }}>{msg.reply_to.sender?.name ?? 'Reply'}</p>
                        <p style={{ margin: 0, color: 'rgba(255,255,255,0.5)', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>{msg.reply_to.body || (msg.reply_to.media_type ? `📎 ${msg.reply_to.media_type}` : '')}</p>
                    </div>
                )}

                {msg.is_deleted ? (
                    <div style={{ padding: '9px 14px', background: 'rgba(255,255,255,0.04)', border: '1px dashed rgba(255,255,255,0.12)', borderRadius: mine ? '18px 5px 5px 18px' : '5px 18px 18px 5px', color: 'rgba(255,255,255,0.35)', fontSize: 13, fontStyle: 'italic' }}>
                        This message was deleted
                    </div>
                ) : msg.media_type === 'audio' && msg.media_url ? (
                    <div className="bb-anim" style={{ padding: '8px 12px', ...bubbleBox(bubbleId, mine) }}>
                        <AudioBubble src={msg.media_url} duration={msg.audio_duration} mine={mine} waveform={msg.waveform} />
                    </div>
                ) : msg.shared ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: '100%' }}>
                        <button type="button"
                            disabled={msg.shared.available === false}
                            onClick={(e) => { e.stopPropagation(); if (msg.shared.url && !msg._optimistic) router.visit(`${msg.shared.url}${msg.shared.type === 'video' && conversationId ? `?from=chat&c=${conversationId}` : ''}`) }}
                            style={{ width: 230, padding: 0, textAlign: 'left', cursor: msg.shared.available === false ? 'default' : 'pointer', borderRadius: 18, overflow: 'hidden', color: '#fff', background: 'rgba(255,255,255,0.10)', border: mine ? '1px solid rgba(255,190,150,0.45)' : '1px solid rgba(255,255,255,0.16)', backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)' }}>
                            {msg.shared.available === false ? (
                                <div style={{ padding: '18px 14px', fontSize: 13, opacity: 0.7 }}>This {KIND[msg.shared.type] ?? 'item'} is no longer available.</div>
                            ) : (
                                <>
                                    <div style={{ position: 'relative', width: '100%', aspectRatio: ratioOf(msg.shared.type), background: msg.shared.type === 'story' && msg.shared.bg ? msg.shared.bg : (msg.shared.type === 'room' ? 'linear-gradient(135deg,#3b1d12,#1a1a1a)' : '#1a1a1a') }}>
                                        {msg.shared.thumbnail
                                            ? <img src={msg.shared.thumbnail} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                                            : <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.4 }}><FallbackIcon t={msg.shared.type} /></span>}
                                        {msg.shared.type === 'video' && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RiPlayCircleFill size={48} color="rgba(255,255,255,0.9)" /></span>}
                                    </div>
                                    <div style={{ padding: '8px 12px 10px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                                            {msg.shared.owner?.avatar_url && <img src={msg.shared.owner.avatar_url} alt="" style={{ width: 18, height: 18, borderRadius: '50%', objectFit: 'cover' }} />}
                                            <span style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{msg.shared.owner?.name || 'Flockr'}</span>
                                        </div>
                                        {msg.shared.type === 'comment' && <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.5, color: '#FF6B35', marginBottom: 2 }}>COMMENT</div>}
                                        {msg.shared.subtitle && msg.shared.type !== 'comment' && msg.shared.type !== 'story' && <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{msg.shared.subtitle}</div>}
                                        {msg.shared.title && <div style={{ fontSize: 12, opacity: 0.75, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{msg.shared.title}</div>}
                                    </div>
                                </>
                            )}
                        </button>
                        {msg.body ? <div className="bb-anim" style={{ padding: '9px 14px', fontSize: 14, overflowWrap: 'anywhere', ...bubbleBox(bubbleId, mine) }}>{bodyNode(msg.body)}</div> : null}
                    </div>
                ) : msg.media_url ? (
                    <div className="bb-anim" style={{ overflow: 'hidden', fontSize: 14, lineHeight: 1.45, wordBreak: 'break-word', ...bubbleBox(bubbleId, mine) }}>
                        <div onClick={() => onOpenLightbox(msg)} style={{ cursor: 'pointer', width: '100%', minWidth: 220, maxWidth: 300, aspectRatio: '1 / 1', overflow: 'hidden' }}>
                            {msg.media_type === 'video'
                                ? <RoomMediaPlayer src={msg.media_url} maxHeight={220} />
                                : <img src={msg.media_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                            }
                        </div>
                        {msg.body && <p style={{ margin: '8px 14px 10px' }}>{msg.body}</p>}
                    </div>
                ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '100%' }}>
        <div className="bb-anim" style={{ padding: '9px 14px', fontSize: 14, lineHeight: 1.45, wordBreak: 'break-word', overflow: 'hidden', ...bubbleBox(bubbleId, mine) }}>
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{bodyNode(msg.body)}</p>
        </div>

        {msg.suggested_products?.length > 0 && (
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', paddingBottom: 2 }}>
                {msg.suggested_products.map(p => (
                    <div key={p.id} style={{ flexShrink: 0, width: 130 }}>
                        <ProductCard product={p} />
                    </div>
                ))}
            </div>
        )}
    </div>
)}

                {!msg.is_deleted && msg.reactions?.length > 0 && (
                    <ReactionChips reactions={msg.reactions} myId={myId} mine={mine} onOpen={() => setRxOpen(true)} />
                    )}
                    {rxOpen && (
                        <ReactionSheet reactions={msg.reactions} myId={myId} people={avatarUser?.id ? { [avatarUser.id]: avatarUser.name } : {}} onRemoveMine={(emoji) => onPressAction('react', msg, emoji)} onClose={() => setRxOpen(false)} />
                )}

                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: msg._failed ? '#f87171' : 'rgba(255,255,255,0.35)', fontSize: 10, padding: mine ? '0 4px 0 0' : '0 0 0 4px' }}>
                    {msg._failed ? 'Not sent' : <>{msg.edited_at && !msg.is_deleted && <span>Edited</span>}<span>{fmtTime(msg.created_at)}</span></>}
                    {mine && showTicks && !msg.is_deleted && <Ticks state={tickState(msg)} />}
                </span>
            </div>
        </div>
    )
}
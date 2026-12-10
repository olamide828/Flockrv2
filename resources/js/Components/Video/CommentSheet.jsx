import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Link, usePage, router } from '@inertiajs/react'
import axios from 'axios'
import { createPortal } from 'react-dom'
import {
  RiCloseLine, RiMoreFill, RiHeartFill, RiHeartLine, RiPushpinFill, RiFlagLine, RiDeleteBinLine,
  RiFileCopyLine, RiSendPlaneFill, RiImageAddLine, RiChat3Line, RiCheckLine,
} from 'react-icons/ri'
import Toast from '@/Components/Toast'
import MentionText from '@/Components/Common/MentionText'
import RingFrame from '@/Components/Story/RingFrame'
import SharePanel from '@/Components/Share/SharePanel'
import ConfirmModal from '@/Components/Community/ConfirmModal'
import MentionSuggest, { detectMention, applyMention, applyMentions } from '@/Components/Common/MentionSuggest'
import { firstChar } from '@/lib/initial'

const ORANGE = '#FF6B35'
const MAX_IMG_MB = 5
const MAX_IMAGES = 4
const REPORT_REASONS = ['Spam', 'Harassment or bullying', 'Hate speech', 'Nudity or sexual content', 'Violence or threats', 'Scam or fraud', 'Misinformation', 'Something else']

// ── emoji suggestions: a default row, with matching ones moved to the front as you type ──
const BASE_EMOJIS = ['😂', '😍', '🔥', '👏', '😮', '🙌', '💯', '❤️', '😭', '🙏', '🤣', '😎']
const WORD_EMOJIS = [
  [/love|luv|beautiful|gorgeous|cute|pretty|nice/i, ['😍', '❤️', '🥰']],
  [/lol|lmao|funny|haha|hehe|joke|laugh/i, ['😂', '🤣', '😭']],
  [/fire|hot|lit|sweet|dope|clean|sharp/i, ['🔥', '💯', '😮']],
  [/congrat|well done|proud|bravo|great|good job|nice one/i, ['👏', '🎉', '🙌']],
  [/thank|thanks|bless|amen|please|pls/i, ['🙏', '❤️', '🥹']],
  [/wow|omg|shock|crazy|wahala|wild/i, ['😮', '😱', '🤯']],
  [/sad|sorry|pain|cry|miss/i, ['😢', '😭', '💔']],
  [/price|cost|buy|how much|where|available|dm/i, ['🛍️', '💸', '👀']],
]
function suggestEmojis(text) {
  const front = []
  for (const [re, list] of WORD_EMOJIS) if (re.test(text)) front.push(...list)
  return [...new Set([...front, ...BASE_EMOJIS])].slice(0, 14)
}

function timeAgo(d) {
  const s = (Date.now() - new Date(d)) / 1000
  if (s < 60)     return 'now'
  if (s < 3600)   return `${Math.floor(s / 60)}m`
  if (s < 86400)  return `${Math.floor(s / 3600)}h`
  if (s < 604800) return `${Math.floor(s / 86400)}d`
  return new Date(d).toLocaleDateString('en-NG', { month: 'short', day: 'numeric' })
}

function Avatar({ user, size = 36 }) {
  return <RingFrame user={user} size={size}><AvatarBase user={user} size={size} /></RingFrame>
}
function AvatarBase({ user, size = 36 }) {
  const [err, setErr] = useState(false)
  const src = !err && user?.avatar_url
  return src
    ? <img src={src} alt={user?.name ?? ''} onError={() => setErr(true)} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, display: 'block' }} />
    : <div style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, background: 'linear-gradient(135deg,#ff5c00,#ff8c00)', color: '#fff', fontWeight: 700, fontSize: size * 0.42, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{firstChar(user?.name)}</div>
}

/** Small round creator avatar with a red heart at its bottom: "the creator liked this comment" */
function CreatorLiked({ owner }) {
  const [tip, setTip] = useState(false)
  useEffect(() => {
    if (!tip) return
    const t = setTimeout(() => setTip(false), 2200)
    return () => clearTimeout(t)
  }, [tip])
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0, marginBottom: 5 }}>
      <button type="button" onClick={(e) => { e.stopPropagation(); setTip(t => !t) }} aria-label="Liked by creator"
        style={{ position: 'relative', display: 'inline-flex', width: 22, height: 22, padding: 0, border: 'none', background: 'none', cursor: 'pointer', lineHeight: 0 }}>
        <span style={{ width: 22, height: 22, borderRadius: '50%', overflow: 'hidden', border: '1.5px solid #111', display: 'block' }}><Avatar user={owner} size={22} /></span>
        <span style={{ position: 'absolute', left: '50%', bottom: -6, transform: 'translateX(-50%)', width: 13, height: 13, borderRadius: '50%', background: '#111', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 0 }}>
          <RiHeartFill size={9} color="#EF4444" style={{ display: 'block' }} />
        </span>
      </button>
      {tip && (
        <span role="tooltip" style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: -6, whiteSpace: 'nowrap', background: 'rgba(40,40,44,0.98)', border: '1px solid rgba(255,255,255,0.14)', color: '#fff', fontSize: 11, fontWeight: 600, padding: '5px 9px', borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.5)', zIndex: 5 }}>
          Liked by creator
          <span style={{ position: 'absolute', top: '100%', left: 14, width: 8, height: 8, background: 'rgba(40,40,44,0.98)', borderRight: '1px solid rgba(255,255,255,0.14)', borderBottom: '1px solid rgba(255,255,255,0.14)', transform: 'translateY(-4px) rotate(45deg)' }} />
        </span>
      )}
    </span>
  )
}

function LikeBtn({ commentId, initialCount = 0, initialLiked = false, onResult, size = 13 }) {
  const [liked, setLiked] = useState(initialLiked)
  const [count, setCount] = useState(initialCount)
  const busy = useRef(false)
  const toggle = async () => {
    if (busy.current) return
    busy.current = true
    const was = liked
    setLiked(!was); setCount(c => was ? Math.max(0, c - 1) : c + 1)
    try {
      const { data } = await axios.post(`/api/comments/${commentId}/like`)
      setLiked(data.liked); setCount(data.likes_count); onResult?.(data)
    } catch { setLiked(was); setCount(c => was ? c + 1 : Math.max(0, c - 1)) }
    finally { busy.current = false }
  }
  return (
    <button onClick={toggle} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: liked ? '#EF4444' : 'rgba(255,255,255,0.4)', fontSize: size - 1, fontWeight: 600, lineHeight: 1 }}>
      {liked ? <RiHeartFill size={size + 1} style={{ display: 'block' }} /> : <RiHeartLine size={size + 1} style={{ display: 'block' }} />}
      {count > 0 && <span>{count}</span>}
    </button>
  )
}

// ── bottom sheet used for the ⋯ menu and the report form (sits inside the comment sheet) ──
function MiniSheet({ title, onClose, children }) {
  // The finger that did the long-press is still lifting when this opens: ignore that "tap" so the sheet stays until they tap outside
  const openedAt = useRef(Date.now())
  const outside = () => { if (Date.now() - openedAt.current > 600) onClose() }
  return (
    <>
      <div onClick={outside} onContextMenu={e => e.preventDefault()} style={{ position: 'absolute', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.55)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 61, background: 'rgba(22,22,24,0.98)', backdropFilter: 'blur(24px)', borderRadius: '20px 20px 0 0', borderTop: '1px solid rgba(255,255,255,0.08)', paddingBottom: 'max(12px, env(safe-area-inset-bottom))', maxHeight: '80%', overflowY: 'auto', animation: 'cs-slideUp .22s ease' }}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}><div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)' }} /></div>
        {title && <p style={{ margin: 0, padding: '4px 20px 10px', color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: 600 }}>{title}</p>}
        {children}
      </div>
    </>
  )
}

function MenuItem({ icon: Icon, label, onClick, danger }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', padding: '14px 20px', background: 'none', border: 'none', cursor: 'pointer', color: danger ? '#EF4444' : '#fff', fontSize: 15, fontWeight: 600, textAlign: 'left' }}>
      <Icon size={20} style={{ display: 'block', flexShrink: 0 }} />{label}
    </button>
  )
}

function ReportSheet({ onClose, onSubmit }) {
  const [reason, setReason] = useState(null)
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <MiniSheet title="Why are you reporting this comment?" onClose={onClose}>
      <div style={{ padding: '0 12px' }}>
        {REPORT_REASONS.map(r => (
          <button key={r} onClick={() => setReason(r)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 10px', background: 'none', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.05)', cursor: 'pointer', color: '#fff', fontSize: 14, textAlign: 'left' }}>
            {r}{reason === r && <RiCheckLine size={18} color={ORANGE} style={{ display: 'block' }} />}
          </button>
        ))}
        {reason && (
          <textarea value={details} onChange={e => setDetails(e.target.value)} maxLength={500} rows={2} placeholder="Add details (optional)"
            style={{ width: '100%', boxSizing: 'border-box', marginTop: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: '10px 12px', color: '#fff', fontSize: 14, outline: 'none', resize: 'none' }} />
        )}
        <button disabled={!reason || busy} onClick={async () => { setBusy(true); await onSubmit(reason, details.trim()); setBusy(false) }}
          style={{ width: '100%', margin: '12px 0 4px', height: 46, borderRadius: 14, border: 'none', cursor: reason ? 'pointer' : 'default', background: reason ? ORANGE : 'rgba(255,255,255,0.08)', color: reason ? '#fff' : 'rgba(255,255,255,0.35)', fontWeight: 700, fontSize: 15 }}>
          {busy ? 'Sending…' : 'Send report'}
        </button>
      </div>
    </MiniSheet>
  )
}

/** Picture with a grey shimmering placeholder until it has loaded */
function LoadImg({ src, style, imgStyle, alt = '', eager }) {
  const [ok, setOk] = useState(false)
  const [bad, setBad] = useState(false)
  return (
    <div style={{ position: 'relative', background: '#1a1a1c', overflow: 'hidden', ...style }}>
      {!ok && !bad && <div className="cs-shimmer" style={{ position: 'absolute', inset: 0 }} />}
      {bad
        ? <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>Couldn't load</div>
        : <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} onLoad={() => setOk(true)} onError={() => setBad(true)}
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', opacity: ok ? 1 : 0, transition: 'opacity .25s', ...imgStyle }} />}
    </div>
  )
}

const imgsOf = (c) => (c.image_urls?.length ? c.image_urls : (c.image_url ? [c.image_url] : []))

/**
 * Full-black viewer.
 *  - swipe SIDEWAYS to see the rest of one comment's pictures
 *  - scroll UP / DOWN to jump to the next / previous comment that has pictures (without closing the viewer)
 */
function ImageViewer({ all, startId, index = 0, onClose }) {
  const list = all.filter(c => imgsOf(c).length)
  const startAt = Math.max(0, list.findIndex(c => c.id === startId))
  const [cur, setCur] = useState(startAt)
  const [pic, setPic] = useState({})              // commentId -> picture index (for the 1/3 counter)
  const box = useRef(null)
  useEffect(() => { const el = box.current?.querySelector(`[data-c="${startAt}"]`); el?.scrollIntoView({ block: 'start' }) }, [startAt])
  const onScroll = (e) => { const h = e.currentTarget.clientHeight; if (h) setCur(Math.round(e.currentTarget.scrollTop / h)) }
  const here = list[cur] || list[0]
  const urlsHere = here ? imgsOf(here) : []
  const at = here ? (pic[here.id] ?? (here.id === list[startAt]?.id ? index : 0)) : 0

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 3600, background: '#000' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'max(12px, env(safe-area-inset-top)) 14px 12px', background: 'linear-gradient(to bottom, rgba(0,0,0,0.7), transparent)', pointerEvents: 'none' }}>
        <span style={{ color: '#fff', fontSize: 13, fontWeight: 700, opacity: urlsHere.length > 1 ? 1 : 0 }}>{at + 1} / {urlsHere.length}</span>
        <button onClick={onClose} aria-label="Close" style={{ pointerEvents: 'auto', width: 38, height: 38, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.16)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0 }}>
          <RiCloseLine size={22} style={{ display: 'block' }} />
        </button>
      </div>

      <div ref={box} onScroll={onScroll} style={{ position: 'absolute', inset: 0, overflowY: 'scroll', scrollSnapType: 'y mandatory', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
        {list.map((c, ci) => {
          const urls = imgsOf(c)
          const u = c.user
          return (
            <section key={c.id} data-c={ci} style={{ height: '100%', width: '100%', scrollSnapAlign: 'start', scrollSnapStop: 'always', position: 'relative', display: 'flex', flexDirection: 'column' }}>
              {/* pictures of THIS comment, side by side */}
              <div onScroll={(e) => { const w = e.currentTarget.clientWidth; if (w) { const k = Math.round(e.currentTarget.scrollLeft / w); setPic(p => (p[c.id] === k ? p : { ...p, [c.id]: k })) } }}
                ref={el => { if (el && ci === startAt && index > 0 && !el.dataset.init) { el.dataset.init = '1'; el.scrollLeft = index * el.clientWidth } }}
                style={{ flex: 1, minHeight: 0, display: 'flex', overflowX: urls.length > 1 ? 'scroll' : 'hidden', overflowY: 'hidden', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
                {urls.map((src, k) => (
                  <div key={k} style={{ flex: '0 0 100%', width: '100%', height: '100%', scrollSnapAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                    <ViewerImage src={src} />
                  </div>
                ))}
              </div>
              {urls.length > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '8px 0' }}>
                  {urls.map((_, k) => <span key={k} style={{ width: 6, height: 6, borderRadius: '50%', background: (pic[c.id] ?? (ci === startAt ? index : 0)) === k ? '#fff' : 'rgba(255,255,255,0.3)' }} />)}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px max(16px, env(safe-area-inset-bottom))', background: 'linear-gradient(to top, rgba(0,0,0,0.9), #000)' }}>
                <Avatar user={u} size={38} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={{ margin: 0, color: '#fff', fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u?.name}</p>
                  <p style={{ margin: '1px 0 0', color: 'rgba(255,255,255,0.55)', fontSize: 12 }}>@{u?.username} · {timeAgo(c.created_at)}</p>
                </div>
                {list.length > 1 && <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>↕ more comments</span>}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function ViewerImage({ src }) {
  const [ok, setOk] = useState(false)
  const [bad, setBad] = useState(false)
  return (
    <>
      {!ok && !bad && <div className="cs-spin" style={{ position: 'absolute', width: 34, height: 34, borderRadius: '50%', border: '3px solid rgba(255,255,255,0.15)', borderTopColor: '#fff' }} />}
      {bad && <span style={{ position: 'absolute', color: 'rgba(255,255,255,0.45)', fontSize: 13 }}>Couldn't load this picture</span>}
      <img src={src} alt="" onLoad={() => setOk(true)} onError={() => setBad(true)} style={{ maxWidth: '100%', maxHeight: '100%', display: 'block', objectFit: 'contain', opacity: ok ? 1 : 0, transition: 'opacity .25s' }} />
    </>
  )
}

// ── One comment or reply ──
function CommentRow({ comment, isReply, onLikeResult, owner, videoOwnerId, currentUserId, isAdmin, onReply, onMenu, onOpenImage, children }) {
  const isCreator = comment.user?.id === videoOwnerId
  const small = isReply
  const pressRef = useRef(null)
  const pt = useRef({ x: 0, y: 0 })
  const startPress = (e) => {
    if (!currentUserId) return
    const t = e.touches?.[0]; if (t) pt.current = { x: t.clientX, y: t.clientY }
    clearTimeout(pressRef.current)
    pressRef.current = setTimeout(() => onMenu(comment, isReply), 450)
  }
  const movePress = (e) => { const t = e.touches?.[0]; if (t && (Math.abs(t.clientX - pt.current.x) > 8 || Math.abs(t.clientY - pt.current.y) > 8)) clearTimeout(pressRef.current) }
  const endPress = () => clearTimeout(pressRef.current)

  return (
    <div data-comment-id={comment.id} onTouchStart={startPress} onTouchMove={movePress} onTouchEnd={endPress} onTouchCancel={endPress}
      onContextMenu={(e) => { if (currentUserId) { e.preventDefault(); onMenu(comment, isReply) } }}
      style={{ display: 'flex', gap: small ? 8 : 10, opacity: comment._opt ? 0.55 : 1, WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}>
      <Link href={`/@${comment.user?.username}`} style={{ flexShrink: 0 }}><Avatar user={comment.user} size={small ? 28 : 36} /></Link>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Link href={`/@${comment.user?.username}`} style={{ textDecoration: 'none' }}><span style={{ color: '#fff', fontSize: small ? 12 : 13, fontWeight: 700 }}>{comment.user?.name}</span></Link>
          {isCreator && <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 999, background: 'rgba(255,107,53,0.18)', border: '1px solid rgba(255,107,53,0.35)', color: ORANGE }}>Creator</span>}
          {comment.is_pinned && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 999, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.6)' }}><RiPushpinFill size={9} style={{ display: 'block' }} />Pinned</span>}
          <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11 }}>{timeAgo(comment.created_at)}</span>
        </div>

        {(comment.body || comment.reply_to_username) && (
          <p style={{ color: 'rgba(255,255,255,0.9)', fontSize: small ? 13 : 14, margin: '4px 0 6px', lineHeight: 1.45, wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
            {comment.reply_to_username && <Link href={`/@${comment.reply_to_username}`} style={{ color: ORANGE, fontWeight: 600, marginRight: 4, textDecoration: 'none' }}>@{comment.reply_to_username}</Link>}
            <MentionText text={comment.body} />
          </p>
        )}

        {(() => {
          const urls = comment.image_urls?.length ? comment.image_urls : (comment.image_url ? [comment.image_url] : [])
          if (!urls.length) return null
          const w = small ? 170 : 220
          if (urls.length === 1) {
            return (
              <button onClick={() => onOpenImage(comment, 0)} aria-label="Open picture" style={{ display: 'block', padding: 0, margin: '2px 0 8px', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, overflow: 'hidden', background: '#000', cursor: 'zoom-in' }}>
                <LoadImg src={urls[0]} style={{ width: w, height: small ? 170 : 200 }} />
              </button>
            )
          }
          return (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, width: w, margin: '2px 0 8px' }}>
              {urls.slice(0, 4).map((u, k) => (
                <button key={k} onClick={() => onOpenImage(comment, k)} aria-label={`Open picture ${k + 1}`} style={{ padding: 0, border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, overflow: 'hidden', cursor: 'zoom-in', background: '#000', aspectRatio: '1 / 1' }}>
                  <LoadImg src={u} style={{ width: '100%', height: '100%' }} />
                </button>
              ))}
            </div>
          )
        })()}

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, minHeight: 24 }}>
          <LikeBtn commentId={comment.id} initialCount={comment.likes_count ?? 0} initialLiked={comment.is_liked_by_me ?? false} size={small ? 12 : 13}
            onResult={(d) => onLikeResult(comment.id, d)} />
          {!comment._opt && <button onClick={() => onReply(comment, isReply)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'rgba(255,255,255,0.4)', fontSize: 12, fontWeight: 600 }}>Reply</button>}
          {comment.liked_by_creator && owner && <CreatorLiked owner={owner} />}
          {currentUserId && !comment._opt && (
            <button onClick={() => onMenu(comment, isReply)} aria-label="More" style={{ marginLeft: 'auto', width: 26, height: 26, borderRadius: '50%', background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.35)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0 }}>
              <RiMoreFill size={17} style={{ display: 'block' }} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

// ── Main ──
export default function CommentSheet({ videoId, videoOwnerId, onClose, onCountChange }) {
  const { auth } = usePage().props
  const me = auth?.user
  const isAdmin = me?.role === 'admin'

  const [comments, setComments] = useState([])
  const [owner, setOwner]       = useState(null)
  const [loading, setLoading]   = useState(true)
  const [body, setBody]         = useState('')
  const [images, setImages]     = useState([])         // up to 4 x { file, url }
  const [posting, setPosting]   = useState(false)
  const [replyTo, setReplyTo]   = useState(null)       // { rootId, tagUsername }
  const [expanded, setExpanded] = useState({})
  const [menu, setMenu]         = useState(null)       // { comment, isReply }
  const [reporting, setReporting] = useState(null)
  const [viewer, setViewer]     = useState(null)
  const [confirmDel, setConfirmDel] = useState(null)
  const [mention, setMention]   = useState(null)
  const [toast, setToast]       = useState(null)
  const inputRef = useRef(null)
  const fileRef  = useRef(null)

  const showToast = (msg, type = 'success') => { setToast({ message: msg, type }); setTimeout(() => setToast(null), 2500) }

  const load = useCallback(() => axios.get(`/api/videos/${videoId}/comments`).then(r => {
    setComments(r.data.data ?? r.data ?? [])
    if (r.data.video_owner) setOwner(r.data.video_owner)
  }), [videoId])

  useEffect(() => { load().catch(() => {}).finally(() => setLoading(false)) }, [load])
  useEffect(() => { if (replyTo) setTimeout(() => inputRef.current?.focus(), 80) }, [replyTo])
  // Opened from a "you were tagged in a comment" notification → show that comment and flash it
  useEffect(() => {
    if (loading || !comments.length) return
    const id = new URLSearchParams(window.location.search).get('comment')
    if (!id) return
    const parent = comments.find(c => String(c.id) === id || (c.replies ?? []).some(r => String(r.id) === id))
    if (parent && String(parent.id) !== id) setExpanded(x => ({ ...x, [parent.id]: true }))
    // the sheet / replies may still be opening: keep looking for a few seconds
    let tries = 0, t
    const look = () => {
      const el = document.querySelector(`[data-comment-id="${id}"]`)
      if (!el) { if (++tries < 14) t = setTimeout(look, 300); return }
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el.animate?.([{ background: 'rgba(255,107,53,0.32)' }, { background: 'rgba(255,107,53,0.32)', offset: 0.6 }, { background: 'transparent' }], { duration: 2800 })
    }
    t = setTimeout(look, 350)
    return () => clearTimeout(t)
  }, [loading])
  const imagesRef = useRef([])
  useEffect(() => { imagesRef.current = images }, [images])
  useEffect(() => () => { imagesRef.current.forEach(i => URL.revokeObjectURL(i.url)) }, [])

  const emojis = useMemo(() => suggestEmojis(body), [body])
  const isOwner = me?.id === videoOwnerId

  const insertEmoji = (e) => {
    const el = inputRef.current
    const at = el?.selectionStart ?? body.length
    const to = el?.selectionEnd ?? at
    const next = (body.slice(0, at) + e + body.slice(to)).slice(0, 500)
    setBody(next)
    setTimeout(() => { el?.focus(); const p = at + e.length; el?.setSelectionRange?.(p, p) }, 0)
  }

  const onInput = (e) => {
    setBody(e.target.value)
    setMention(detectMention(e.target.value, e.target.selectionStart))
  }

  const pickFile = (e) => {
    const picked = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!picked.length) return
    const room = MAX_IMAGES - images.length
    if (room <= 0) { showToast(`You can add up to ${MAX_IMAGES} pictures.`, 'error'); return }
    const ok = []
    for (const f of picked.slice(0, room)) {
      if (!/^image\//.test(f.type)) { showToast('Only pictures can be added for now.', 'error'); continue }
      if (f.size > MAX_IMG_MB * 1024 * 1024) { showToast(`A picture was too big (max ${MAX_IMG_MB}MB).`, 'error'); continue }
      ok.push({ file: f, url: URL.createObjectURL(f) })
    }
    if (picked.length > room) showToast(`Only ${MAX_IMAGES} pictures per comment.`, 'error')
    if (ok.length) setImages(prev => [...prev, ...ok])
  }
  const removeImage = (k) => setImages(prev => { URL.revokeObjectURL(prev[k]?.url); return prev.filter((_, j) => j !== k) })

  const handleReply = useCallback((comment, isReply) => {
    const rootId = isReply ? comments.find(c => (c.replies ?? []).some(r => r.id === comment.id))?.id : comment.id
    if (!rootId) return
    setExpanded(x => ({ ...x, [rootId]: true }))
    setReplyTo({ rootId, tagUsername: isReply ? comment.user?.username : null })
  }, [comments])

  const handlePin = async (comment) => {
    try {
      await axios.post(`/api/comments/${comment.id}/pin`)
      await load()
      showToast(comment.is_pinned ? 'Comment unpinned' : 'Comment pinned')
    } catch { showToast('Could not pin that comment', 'error') }
  }

  const handleDelete = async (comment, isReply) => {
    if (isReply) {
      setComments(prev => prev.map(c => ({ ...c, replies: (c.replies ?? []).filter(r => r.id !== comment.id) })))
      onCountChange?.(-1)
    } else {
      const n = comment.replies?.length ?? 0
      setComments(prev => prev.filter(c => c.id !== comment.id))
      onCountChange?.(-(1 + n))
    }
    try { await axios.delete(`/api/comments/${comment.id}`); showToast('Comment deleted') }
    catch { showToast('Could not delete that comment', 'error'); load().catch(() => {}) }
  }

  const submitReport = async (reason, description) => {
    try {
      const { data } = await axios.post(`/api/comments/${reporting.id}/report`, { reason, description: description || undefined })
      showToast(data.message ?? 'Report sent')
      setReporting(null)
    } catch (e) { showToast(e.response?.data?.message ?? 'Could not send the report', 'error') }
  }

  const handleSubmit = async (e) => {
    e?.preventDefault?.()
    if (!me) { router.visit('/login'); return }
    const text = body.trim()
    if ((!text && !images.length) || posting) return
    setPosting(true)

    const parentId = replyTo?.rootId ?? null
    const tagUser  = replyTo?.tagUsername ?? null
    const imgs     = images

    const optimistic = {
      id: `opt-${Date.now()}`, body: text, user: me, created_at: new Date().toISOString(), likes_count: 0, replies: [],
      reply_to_username: tagUser, is_pinned: false, image_url: imgs[0]?.url ?? null, image_urls: imgs.map(i => i.url), _opt: true,
    }
    if (parentId) {
      setComments(prev => prev.map(c => c.id === parentId ? { ...c, replies: [...(c.replies ?? []), optimistic] } : c))
      setExpanded(x => ({ ...x, [parentId]: true }))
    } else {
      setComments(prev => [optimistic, ...prev]); onCountChange?.(1)
    }
    setBody(''); setReplyTo(null); setImages([]); setMention(null)

    try {
      const fd = new FormData()
      if (text) fd.append('body', text)
      if (parentId) fd.append('parent_id', parentId)
      if (tagUser) fd.append('reply_to_username', tagUser)
      imgs.forEach(i => fd.append('images[]', i.file))
      const { data } = await axios.post(`/api/videos/${videoId}/comments`, fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
      if (parentId) setComments(prev => prev.map(c => c.id === parentId ? { ...c, replies: (c.replies ?? []).map(r => r.id === optimistic.id ? { ...data, reply_to_username: tagUser } : r) } : c))
      else { setComments(prev => prev.map(c => c.id === optimistic.id ? data : c)); showToast('Comment added') }
    } catch (err) {
      if (parentId) setComments(prev => prev.map(c => c.id === parentId ? { ...c, replies: (c.replies ?? []).filter(r => r.id !== optimistic.id) } : c))
      else { setComments(prev => prev.filter(c => c.id !== optimistic.id)); onCountChange?.(-1) }
      setBody(text); if (imgs.length) setImages(imgs)
      const errs = err.response?.data?.errors
      showToast(err.response?.data?.message ?? (errs && Object.values(errs)[0]?.[0]) ?? 'Could not post your comment', 'error')
    } finally { setPosting(false) }
  }

  const totalCount = comments.reduce((s, c) => s + 1 + (c.replies?.length ?? 0), 0)
  const replyingToComment = replyTo ? comments.find(c => c.id === replyTo.rootId) : null
  const canSend = (body.trim() || images.length) && !posting

  const menuComment = menu?.comment
  const canDeleteMenu = menuComment && me && (menuComment.user?.id === me.id || isOwner || isAdmin)
  const onLikeResult = (id, d) => setComments(prev => prev.map(c => c.id === id ? { ...c, liked_by_creator: d.liked_by_creator } : { ...c, replies: (c.replies ?? []).map(r => r.id === id ? { ...r, liked_by_creator: d.liked_by_creator } : r) }))
  const rowProps = { onLikeResult, owner, videoOwnerId, currentUserId: me?.id, isAdmin, onReply: handleReply, onMenu: (comment, isReply) => setMenu({ comment, isReply }), onOpenImage: (comment, index) => setViewer({ comment, index }) }

  return (
    <>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 30, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)' }} />

      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 40, background: 'linear-gradient(180deg,#161618,#0e0e10)', borderRadius: '22px 22px 0 0', borderTop: '1px solid rgba(255,255,255,0.09)', display: 'flex', flexDirection: 'column', height: '78vh', animation: 'cs-slideUp 0.28s cubic-bezier(0.32,0.72,0,1)', overflow: 'hidden' }}>

        <div style={{ display: 'flex', justifyContent: 'center', padding: '9px 0 0', flexShrink: 0 }}><div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.18)' }} /></div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 16px 12px', borderBottom: '1px solid rgba(255,255,255,0.07)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
            <span style={{ color: '#fff', fontWeight: 800, fontSize: 16, letterSpacing: '-0.2px' }}>Comments</span>
            {!loading && totalCount > 0 && <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, fontWeight: 600 }}>{totalCount}</span>}
          </div>
          <button onClick={onClose} aria-label="Close comments" style={{ width: 32, height: 32, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff', padding: 0, lineHeight: 0 }}>
            <RiCloseLine size={18} style={{ display: 'block' }} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 16px 8px', display: 'flex', flexDirection: 'column', gap: 20, scrollbarWidth: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}>
          {loading && Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, opacity: 1 - i * 0.2 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,0.07)', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ width: 80, height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.07)', marginBottom: 8 }} />
                <div style={{ width: '90%', height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.05)', marginBottom: 5 }} />
                <div style={{ width: '65%', height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.04)' }} />
              </div>
            </div>
          ))}

          {!loading && comments.length === 0 && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '40px 0' }}>
              <RiChat3Line size={40} color="rgba(255,255,255,0.2)" />
              <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 14, margin: 0, fontWeight: 600 }}>No comments yet</p>
              <p style={{ color: 'rgba(255,255,255,0.25)', fontSize: 12, margin: 0 }}>Be the first to say something</p>
            </div>
          )}

          {!loading && comments.map(comment => {
            const replies = comment.replies ?? []
            const open = !!expanded[comment.id]
            return (
              <CommentRow key={comment.id} comment={comment} isReply={false} {...rowProps}>
                {replies.length > 0 && (
                  <button onClick={() => setExpanded(x => ({ ...x, [comment.id]: !open }))} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: ORANGE, fontSize: 12, fontWeight: 700 }}>
                    <span style={{ width: 22, height: 1.5, background: 'rgba(255,107,53,0.45)', borderRadius: 1 }} />
                    {open ? 'Hide replies' : `View ${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`}
                  </button>
                )}
                {open && replies.length > 0 && (
                  <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {replies.map(r => <CommentRow key={r.id} comment={r} isReply {...rowProps} />)}
                  </div>
                )}
              </CommentRow>
            )
          })}
        </div>

        {/* composer */}
        <div style={{ flexShrink: 0, borderTop: '1px solid rgba(255,255,255,0.07)', padding: '8px 12px', paddingBottom: 'max(12px, env(safe-area-inset-bottom))', background: 'rgba(14,14,16,0.9)' }}>
          {replyTo && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, padding: '6px 10px', background: 'rgba(255,107,53,0.08)', borderRadius: 10, border: '1px solid rgba(255,107,53,0.2)' }}>
              <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12 }}>Replying to <span style={{ color: ORANGE, fontWeight: 600 }}>@{replyTo.tagUsername ?? replyingToComment?.user?.username}</span></span>
              <button onClick={() => setReplyTo(null)} aria-label="Cancel reply" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 2, lineHeight: 0 }}><RiCloseLine size={14} style={{ display: 'block' }} /></button>
            </div>
          )}

          {me ? (
            <>
              {mention && (
                <div style={{ marginBottom: 8 }}>
                  <MentionSuggest query={mention.query} onClose={() => setMention(null)}
                    onPickMany={(us) => { setBody(b => applyMentions(b, mention, us.map(u => u.username))); setTimeout(() => inputRef.current?.focus(), 0) }} />
                </div>
              )}

              {images.length > 0 && (
                <div style={{ display: 'flex', gap: 8, marginBottom: 8, overflowX: 'auto', paddingTop: 8, paddingBottom: 2, scrollbarWidth: 'none' }}>
                  {images.map((im, k) => (
                    <div key={im.url} style={{ position: 'relative', flex: '0 0 auto' }}>
                      <img src={im.url} alt="" style={{ height: 72, width: 72, objectFit: 'cover', borderRadius: 12, display: 'block', border: '1px solid rgba(255,255,255,0.12)' }} />
                      <button onClick={() => removeImage(k)} aria-label="Remove picture" style={{ position: 'absolute', top: -7, right: -7, width: 22, height: 22, borderRadius: '50%', background: '#2a2a2e', border: '1px solid rgba(255,255,255,0.25)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0 }}>
                        <RiCloseLine size={13} style={{ display: 'block' }} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* emoji suggestions */}
              <div style={{ display: 'flex', gap: 4, overflowX: 'auto', scrollbarWidth: 'none', marginBottom: 8, paddingBottom: 2 }}>
                {emojis.map(em => (
                  <button key={em} type="button" onMouseDown={e => e.preventDefault()} onClick={() => insertEmoji(em)} aria-label={`Add ${em}`}
                    style={{ flex: '0 0 auto', width: 34, height: 34, borderRadius: '50%', border: 'none', cursor: 'pointer', fontSize: 20, background: 'rgba(255,255,255,0.06)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 1 }}>{em}</button>
                ))}
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Avatar user={me} size={32} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 999, padding: '0 6px 0 14px', gap: 6 }}>
                  <input ref={inputRef} value={body} onChange={onInput} onClick={e => setMention(detectMention(body, e.target.selectionStart))}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e) } }}
                    placeholder={replyTo ? `Reply to @${replyTo.tagUsername ?? replyingToComment?.user?.username}…` : 'Add a comment… use @ to tag'}
                    maxLength={500}
                    style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: '#fff', fontSize: 14, padding: '10px 0', WebkitUserSelect: 'text', userSelect: 'text' }} />
                  {body.length > 400 && <span style={{ fontSize: 10, color: body.length >= 500 ? '#EF4444' : 'rgba(255,255,255,0.3)', flexShrink: 0 }}>{500 - body.length}</span>}
                  <button type="button" onClick={() => fileRef.current?.click()} aria-label="Add a picture" style={{ width: 32, height: 32, borderRadius: '50%', border: 'none', background: 'none', cursor: 'pointer', color: images.length ? ORANGE : 'rgba(255,255,255,0.55)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0, flexShrink: 0 }}>
                    <RiImageAddLine size={20} style={{ display: 'block' }} />
                  </button>
                  <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={pickFile} style={{ display: 'none' }} />
                </div>
                <button type="submit" disabled={!canSend} aria-label="Send" style={{ width: 38, height: 38, borderRadius: '50%', flexShrink: 0, border: 'none', cursor: canSend ? 'pointer' : 'default', background: canSend ? ORANGE : 'rgba(255,255,255,0.07)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0, transition: 'background .2s' }}>
                  <RiSendPlaneFill size={17} color={canSend ? '#fff' : 'rgba(255,255,255,0.3)'} style={{ display: 'block' }} />
                </button>
              </form>
            </>
          ) : (
            <button onClick={() => router.visit('/login')} style={{ width: '100%', padding: 12, background: 'rgba(255,107,53,0.1)', border: '1px solid rgba(255,107,53,0.25)', borderRadius: 14, color: ORANGE, fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>Log in to comment</button>
          )}
        </div>

        {menu && (
          <MiniSheet onClose={() => setMenu(null)}>
            {/* who said what */}
            <div style={{ display: 'flex', gap: 10, padding: '2px 18px 12px', alignItems: 'center' }}>
              <Avatar user={menuComment.user} size={34} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <p style={{ margin: 0, color: '#fff', fontSize: 13, fontWeight: 700 }}>{menuComment.user?.name}</p>
                <p style={{ margin: '1px 0 0', color: 'rgba(255,255,255,0.55)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{menuComment.body || 'Picture'}</p>
              </div>
            </div>
            {/* send it to people on Flockr */}
            {me && <>
              <p style={{ margin: 0, padding: '0 18px 6px', color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>SEND TO</p>
              <SharePanel type="comment" id={menuComment.id} />
            </>}
            <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '2px 18px 4px' }} />
            {isOwner && !menu.isReply && <MenuItem icon={RiPushpinFill} label={menuComment.is_pinned ? 'Unpin comment' : 'Pin comment'} onClick={() => { const c = menuComment; setMenu(null); handlePin(c) }} />}
            {menuComment.body && <MenuItem icon={RiFileCopyLine} label="Copy text" onClick={() => { navigator.clipboard?.writeText(menuComment.body).then(() => showToast('Copied')).catch(() => {}); setMenu(null) }} />}
            {me && menuComment.user?.id !== me.id && <MenuItem icon={RiFlagLine} label="Report comment" onClick={() => { setReporting(menuComment); setMenu(null) }} />}
            {canDeleteMenu && <MenuItem icon={RiDeleteBinLine} danger label="Delete comment" onClick={() => { setConfirmDel({ comment: menu.comment, isReply: menu.isReply }); setMenu(null) }} />}
          </MiniSheet>
        )}
        {confirmDel && (
          <ConfirmModal title="Delete this comment?" message="This can't be undone." confirmLabel="Delete" cancelLabel="Cancel" danger
            onConfirm={() => { const d = confirmDel; setConfirmDel(null); handleDelete(d.comment, d.isReply) }} onClose={() => setConfirmDel(null)} />
        )}
        {reporting && <ReportSheet onClose={() => setReporting(null)} onSubmit={submitReport} />}
      </div>

      {viewer && createPortal(<ImageViewer all={comments.flatMap(c => [c, ...(c.replies ?? [])])} startId={viewer.comment.id} index={viewer.index} onClose={() => setViewer(null)} />, document.body)}

      {toast && (
        <div style={{ position: 'absolute', bottom: 150, left: '50%', transform: 'translateX(-50%)', zIndex: 70, pointerEvents: 'none' }}>
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </div>
      )}

      <style>{`
        @keyframes cs-slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
        @keyframes cs-shimmer { 0% { background-position: -300px 0; } 100% { background-position: 300px 0; } }
        @keyframes cs-spin { to { transform: rotate(360deg); } }
        .cs-shimmer { background: linear-gradient(90deg, #1a1a1c 25%, #2a2a2e 50%, #1a1a1c 75%); background-size: 600px 100%; animation: cs-shimmer 1.3s infinite linear; }
        .cs-spin { animation: cs-spin .8s linear infinite; }
      `}</style>
    </>
  )
}

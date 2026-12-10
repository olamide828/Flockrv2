import BirthdayMark from '@/Components/Birthday/BirthdayMark'
import { RiUserFollowLine, RiUserAddLine, RiStore3Line, RiCalendarCheckLine } from 'react-icons/ri'
import { useRef, useState } from 'react'
import { useFollowing, toggleFollow } from '@/lib/followStore'

const fmt = (d) => { try { return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) } catch { return null } }
const short = (n) => { n = Number(n) || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n) }

/** Always the first thing in a chat — it stays at the top as messages arrive. */
export default function ConversationStartCard({ other, onFollowChange, startedAt }) {
    const following = useFollowing(other?.id, other?.i_follow_them)
    const [busy, setBusy] = useState(false)
    const startFollowing = useRef(!!other?.i_follow_them).current
    if (!other) return null
    // counts move instantly when you follow/unfollow, no refresh needed
    const followers = Math.max(0, (Number(other.followers_count) || 0) + (following ? 1 : 0) - (startFollowing ? 1 : 0))
    const started = startedAt ? fmt(startedAt) : null

    const follow = async () => {
        if (busy) return
        setBusy(true)
        try { const now = await toggleFollow(other.id, following); onFollowChange?.(now) } catch {}
        setBusy(false)
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '4px 20px 22px', textAlign: 'center' }}>
            {other.avatar_url
                ? <img src={other.avatar_url} alt={other.name} style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', marginBottom: 10 }} />
                : <div style={{ width: 72, height: 72, borderRadius: '50%', marginBottom: 10, background: 'linear-gradient(135deg,#ff5c00,#ff8c00)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: 28 }}>{other.name?.[0]?.toUpperCase()}</div>}
            <p style={{ margin: 0, color: '#fff', fontWeight: 700, fontSize: 16 }}>{other.name}<BirthdayMark userId={other.id} size={15} /></p>
            <p style={{ margin: '2px 0 8px', color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>@{other.username}</p>

            {other.bio ? <p style={{ margin: '0 0 10px', maxWidth: 280, color: 'rgba(255,255,255,0.6)', fontSize: 12.5, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{other.bio}</p> : null}

            <div style={{ display: 'flex', gap: 18, marginBottom: 10 }}>
                <div><strong style={{ color: '#fff', fontSize: 14 }}>{short(followers)}</strong> <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>Followers</span></div>
                <div><strong style={{ color: '#fff', fontSize: 14 }}>{short(other.following_count)}</strong> <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>Following</span></div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 12 }}>
                {other.role === 'seller' && <span style={chip('#FF6B35', 'rgba(255,107,53,0.14)')}><RiStore3Line size={11} /> Seller</span>}
                {other.follows_me && <span style={chip('rgba(255,255,255,0.55)', 'rgba(255,255,255,0.07)')}>Follows you</span>}
                {other.follows_me && following && <span style={chip('#34d399', 'rgba(52,211,153,0.12)')}>Flockmates 🤝</span>}
            </div>

            {!following && (
                <button onClick={follow} disabled={busy} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 22px', background: '#FF6B35', border: 'none', borderRadius: 999, color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer', opacity: busy ? 0.7 : 1 }}>
                    {other.follows_me ? <><RiUserFollowLine size={14} /> Follow Back</> : <><RiUserAddLine size={14} /> Follow</>}
                </button>
            )}

            <p style={{ margin: '16px 0 0', color: 'rgba(255,255,255,0.3)', fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}>
                <RiCalendarCheckLine size={13} /> {started ? `You started chatting ${started}` : 'Say hello 👋'}
            </p>
        </div>
    )
}

const chip = (color, bg) => ({ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 999, background: bg, color, fontSize: 11, fontWeight: 700 })

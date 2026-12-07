import { useStoryRing, openStoryFor } from '@/lib/storyRings'

/**
 * Wrap any avatar to give it the story ring when that person has a live story.
 * Unseen = glowing in the story's colour. Already seen (and your own, once you've looked) = soft grey.
 * Tapping the ring opens the story.
 */
export default function RingFrame({ user, size = 40, children, style, clickable = true }) {
    const st = useStoryRing(user?.id, size >= 24)
    if (!st?.has_story) return children
    const unseen = !st.all_seen
    const color = st.ring_color || '#ff5c00'
    const gap = size >= 56 ? 4 : 3
    return (
        <span style={{ position: 'relative', display: 'inline-block', width: size, height: size, flexShrink: 0, lineHeight: 0, ...style }}>
            {children}
            <span aria-hidden style={{ position: 'absolute', inset: -gap - 1, borderRadius: '50%', pointerEvents: 'none', border: `${size >= 56 ? 3 : 2}px solid ${unseen ? color : 'rgba(255,255,255,0.28)'}`, boxShadow: unseen ? `0 0 ${size >= 56 ? 14 : 8}px ${color}88` : 'none' }} />
            {clickable && (
                <span role="button" aria-label="View story" onClick={(e) => { e.preventDefault(); e.stopPropagation(); openStoryFor({ id: user.id, name: user.name, username: user.username, avatar_url: user.avatar_url }) }}
                    style={{ position: 'absolute', inset: -gap - 1, borderRadius: '50%', cursor: 'pointer', zIndex: 2 }} />
            )}
        </span>
    )
}

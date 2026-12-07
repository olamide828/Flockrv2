/**
 * Round avatar with a story ring (like Instagram) and an optional blue "+" badge at the bottom-right.
 * status: { has_story, all_seen, ring_color }   – ring takes the colour of the story's background.
 */
export default function StoryRing({ src, name = '', size = 64, status, onOpen, onPlus, showPlus = false, children, style }) {
    const has = !!status?.has_story
    const unseen = has && !status?.all_seen
    const color = status?.ring_color || '#ff5c00'
    const pad = has ? 3 : 0
    const ringBg = unseen
        ? `conic-gradient(from 200deg, ${color}, #ffb300, ${color})`
        : has ? 'rgba(255,255,255,0.28)' : 'transparent'
    const inner = size - pad * 2 - (has ? 4 : 0)

    return (
        <div style={{ position: 'relative', width: size, height: size, flexShrink: 0, ...style }}>
            <div role={has && onOpen ? 'button' : undefined} tabIndex={has && onOpen ? 0 : undefined} aria-label={has ? 'View story' : undefined}
                onClick={has && onOpen ? (e) => { e.stopPropagation(); onOpen() } : undefined}
                style={{ width: size, height: size, borderRadius: '50%', padding: pad, background: ringBg, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', cursor: has && onOpen ? 'pointer' : 'default', boxShadow: unseen ? `0 0 14px ${color}66` : 'none' }}>
                <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#050505', padding: has ? 2 : 0, boxSizing: 'border-box' }}>
                    {src
                        ? <img src={src} alt={name} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover', display: 'block' }} />
                        : <div style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#222', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: Math.max(12, inner * 0.4) }}>{Array.from(name || '?')[0]}</div>}
                </div>
            </div>
            {children}
            {showPlus && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onPlus?.() }} aria-label="Add to your story"
                    style={{ position: 'absolute', right: -2, bottom: -2, width: Math.max(20, size * 0.32), height: Math.max(20, size * 0.32), borderRadius: '50%', background: '#1d9bf0', border: '2px solid #050505', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', lineHeight: 0 }}>
                    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" style={{ display: 'block' }}><path d="M12 5v14M5 12h14" /></svg>
                </button>
            )}
        </div>
    )
}

/** Drop inside a position:relative avatar wrapper: draws the ring around it + the blue "+" (own profile only). */
export function StoryRingOverlay({ status, plus, onPlus, size = 28, inset = 5 }) {
    const has = !!status?.has_story
    const unseen = has && !status?.all_seen
    const color = status?.ring_color || '#ff5c00'
    return (
        <>
            {has && (
                <span aria-hidden style={{ position: 'absolute', top: -inset, left: -inset, right: -inset, bottom: -inset, borderRadius: '50%', border: `3px solid ${unseen ? color : 'rgba(255,255,255,0.3)'}`, boxShadow: unseen ? `0 0 16px ${color}99, inset 0 0 8px ${color}55` : 'none', pointerEvents: 'none' }} />
            )}
            {plus && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onPlus?.() }} aria-label="Add to your story"
                    style={{ position: 'absolute', right: -2, bottom: -2, width: size, height: size, borderRadius: '50%', background: '#1d9bf0', border: '2.5px solid #050505', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, cursor: 'pointer', lineHeight: 0, zIndex: 3 }}>
                    <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" style={{ display: 'block' }}><path d="M12 5v14M5 12h14" /></svg>
                </button>
            )}
        </>
    )
}

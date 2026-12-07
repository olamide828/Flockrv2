import { useEffect, useRef, useState } from 'react'
import { RiArchiveLine, RiInboxUnarchiveLine, RiDeleteBinLine, RiProhibitedLine, RiPushpinLine, RiUnpinLine } from 'react-icons/ri'

const W = 76   // width of each action

/**
 * Swipe a chat row to the right to reveal Archive / Block / Delete.
 * `open` + `onOpenChange` let the parent keep only one row open at a time.
 */
export default function SwipeRow({ children, open, onOpenChange, archived, blocked, pinned, canPin = true, onPin, canBlock = true, onArchive, onBlock, onDelete }) {
    const count = (canBlock ? 3 : 2) + (canPin && onPin ? 1 : 0)
    const max = W * count
    const [dx, setDx] = useState(0)
    const [drag, setDrag] = useState(false)
    const st = useRef({ x: 0, y: 0, base: 0, axis: null, moved: false })
    const rootRef = useRef(null)

    // Tap anywhere else (or scroll the list) and the open row closes by itself.
    useEffect(() => {
        if (!open) return
        const away = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) onOpenChange?.(false) }
        const scroll = () => onOpenChange?.(false)
        document.addEventListener('pointerdown', away, true)
        document.addEventListener('touchstart', away, true)
        window.addEventListener('scroll', scroll, true)
        return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('touchstart', away, true); window.removeEventListener('scroll', scroll, true) }
    }, [open])

    const offset = drag ? dx : (open ? max : 0)

    const start = (e) => { const t = e.touches[0]; st.current = { x: t.clientX, y: t.clientY, base: open ? max : 0, axis: null, moved: false }; setDx(open ? max : 0) }
    const move = (e) => {
        const t = e.touches[0], s = st.current
        const ddx = t.clientX - s.x, ddy = t.clientY - s.y
        if (!s.axis) { if (Math.abs(ddx) < 6 && Math.abs(ddy) < 6) return; s.axis = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y' }
        if (s.axis !== 'x') return
        s.moved = true; setDrag(true)
        setDx(Math.max(0, Math.min(max, s.base + ddx)))
    }
    const end = () => {
        const s = st.current
        if (s.axis === 'x') { const shouldOpen = dx > max * 0.4; onOpenChange?.(shouldOpen) }
        setDrag(false)
        setTimeout(() => { st.current.moved = false }, 0)
    }
    const act = (fn) => (e) => { e.stopPropagation(); onOpenChange?.(false); fn?.() }
    const btn = (bg, label, Icon, fn) => (
        <button type="button" onClick={act(fn)} aria-label={label} style={{ flex: '1 1 0', minWidth: 0, border: 'none', background: bg, color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 11, fontWeight: 700, cursor: 'pointer', padding: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>
            <Icon size={20} />{label}
        </button>
    )

    return (
        <div ref={rootRef} style={{ position: 'relative', overflow: 'hidden', isolation: 'isolate' }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: offset, display: 'flex', overflow: 'hidden', background: '#0d0d0d', visibility: offset > 0 ? 'visible' : 'hidden', pointerEvents: offset > 0 ? 'auto' : 'none', transition: drag ? 'none' : 'width .22s ease' }} aria-hidden={offset === 0}>
                {canPin && onPin && btn('#8b5cf6', pinned ? 'Unpin' : 'Pin', pinned ? RiUnpinLine : RiPushpinLine, onPin)}
                {btn('#3b82f6', archived ? 'Unarchive' : 'Archive', archived ? RiInboxUnarchiveLine : RiArchiveLine, onArchive)}
                {canBlock && btn('#f59e0b', blocked ? 'Unblock' : 'Block', RiProhibitedLine, onBlock)}
                {btn('#ef4444', 'Delete', RiDeleteBinLine, onDelete)}
            </div>
            <div
                onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}
                onClickCapture={(e) => { if (st.current.moved) { e.stopPropagation(); e.preventDefault() } else if (open) { e.stopPropagation(); e.preventDefault(); onOpenChange?.(false) } }}
                style={{ position: 'relative', zIndex: 1, background: '#0d0d0d', transform: `translateX(${offset}px)`, transition: drag ? 'none' : 'transform .22s ease', touchAction: 'pan-y' }}>
                {children}
            </div>
        </div>
    )
}

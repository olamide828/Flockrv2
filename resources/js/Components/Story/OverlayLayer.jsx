import { useEffect, useRef, useState } from 'react'
import { RiCloseLine, RiAddLine, RiSubtractLine, RiCheckLine } from 'react-icons/ri'

export const OVERLAY_COLORS = ['#ffffff', '#000000', '#ff5c00', '#facc15', '#22c55e', '#38bdf8', '#e11d48', '#a855f7']

/** Scale so text looks the same on a phone and a laptop: sizes are designed for a 390px-wide story. */
function useScale(ref) {
    const [k, setK] = useState(1)
    useEffect(() => {
        const el = ref.current; if (!el) return
        const f = () => setK((el.clientWidth || 390) / 390)
        f()
        let ro; try { ro = new ResizeObserver(f); ro.observe(el) } catch { window.addEventListener('resize', f) }
        return () => { try { ro?.disconnect() } catch {}; window.removeEventListener('resize', f) }
    }, [ref])
    return k
}

/**
 * Text laid over a story. Positions are percentages of the box, so they land in the same place for everyone.
 * editable: drag to move, tap to edit. Read-only in the viewer.
 */
export default function OverlayLayer({ overlays = [], onChange, editable = false, onEdit }) {
    const box = useRef(null)
    const k = useScale(box)
    const drag = useRef(null)

    const down = (e, i) => {
        if (!editable) return
        e.stopPropagation()
        const r = box.current.getBoundingClientRect()
        drag.current = { i, r, moved: false }
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
    }
    const move = (e) => {
        const d = drag.current; if (!d) return
        d.moved = true
        const x = Math.max(4, Math.min(96, ((e.clientX - d.r.left) / d.r.width) * 100))
        const y = Math.max(4, Math.min(96, ((e.clientY - d.r.top) / d.r.height) * 100))
        onChange(overlays.map((o, j) => (j === d.i ? { ...o, x, y } : o)))
    }
    const up = () => { const d = drag.current; drag.current = null; if (d && !d.moved) onEdit?.(d.i) }

    return (
        <div ref={box} style={{ position: 'absolute', inset: 0, pointerEvents: editable ? 'auto' : 'none', overflow: 'hidden' }}>
            {overlays.map((o, i) => (
                <div key={i} onPointerDown={e => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
                    style={{ position: 'absolute', left: `${o.x}%`, top: `${o.y}%`, transform: 'translate(-50%, -50%)', maxWidth: '86%', textAlign: 'center', color: o.color || '#fff', fontWeight: 800, fontSize: (o.size || 28) * k, lineHeight: 1.2, textShadow: o.color === '#000000' ? '0 1px 6px rgba(255,255,255,0.4)' : '0 2px 10px rgba(0,0,0,0.65)', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', touchAction: 'none', cursor: editable ? 'grab' : 'default', userSelect: 'none', padding: 4 }}>
                    {o.text}
                </div>
            ))}
        </div>
    )
}

/** Bar shown while editing one piece of text: type, colour, size, done, delete. */
export function OverlayEditor({ value, onChange, onDone, onDelete }) {
    const ref = useRef(null)
    useEffect(() => { ref.current?.focus() }, [])
    return (
        <div style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 }}>
            <textarea ref={ref} value={value.text} onChange={e => onChange({ ...value, text: e.target.value.slice(0, 100) })} placeholder="Type something" rows={3}
                style={{ width: '100%', background: 'none', border: 'none', outline: 'none', resize: 'none', textAlign: 'center', color: value.color, fontWeight: 800, fontSize: Math.min(40, value.size || 28), lineHeight: 1.2 }} />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                {OVERLAY_COLORS.map(c => <button key={c} onClick={() => onChange({ ...value, color: c })} aria-label={`Colour ${c}`} style={{ width: 28, height: 28, borderRadius: '50%', background: c, border: c === value.color ? '3px solid #ff5c00' : '2px solid rgba(255,255,255,0.4)', cursor: 'pointer', padding: 0 }} />)}
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <button onClick={() => onChange({ ...value, size: Math.max(14, (value.size || 28) - 4) })} aria-label="Smaller" style={rb}><RiSubtractLine size={18} /></button>
                <span style={{ color: '#fff', fontSize: 13, opacity: 0.7 }}>Size</span>
                <button onClick={() => onChange({ ...value, size: Math.min(64, (value.size || 28) + 4) })} aria-label="Bigger" style={rb}><RiAddLine size={18} /></button>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={onDelete} style={{ ...rb, width: 'auto', padding: '0 18px', borderRadius: 999, color: '#fca5a5' }}><RiCloseLine size={18} /> Remove</button>
                <button onClick={onDone} style={{ ...rb, width: 'auto', padding: '0 22px', borderRadius: 999, background: '#fff', color: '#000', fontWeight: 800 }}><RiCheckLine size={18} /> Done</button>
            </div>
        </div>
    )
}
const rb = { width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer', fontSize: 14 }

/** Hook that holds the overlay list + which one is being edited. */
export function useOverlays() {
    const [overlays, setOverlays] = useState([])
    const [editing, setEditing] = useState(null)
    const add = () => { setOverlays(o => (o.length >= 8 ? o : [...o, { text: '', x: 50, y: 50, color: '#ffffff', size: 28 }])); setEditing(overlays.length >= 8 ? null : overlays.length) }
    const update = (v) => setOverlays(o => o.map((x, i) => (i === editing ? v : x)))
    const remove = () => { setOverlays(o => o.filter((_, i) => i !== editing)); setEditing(null) }
    const done = () => { setOverlays(o => o.filter(x => x.text.trim())); setEditing(null) }
    return { overlays, setOverlays, editing, setEditing, add, update, remove, done }
}

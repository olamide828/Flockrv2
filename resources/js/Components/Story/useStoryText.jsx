import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import OverlayLayer from '../Upload/OverlayLayer'
import TextEditor from '../Upload/TextEditor'
import OverlayBlock from '../Upload/OverlayBlock'
import { ensureTextFonts, normalizeOverlay } from '../../lib/textOverlays'

/**
 * Story text = the SAME text tools as the video upload: fonts, colours, outline / highlight, alignment,
 * size slider, drag / pinch / rotate, drag-to-bin. This hook wires them to a frame (a 9:16 box).
 *
 *   const tx = useStoryText()
 *   <div ref={tx.bindFrame} style={{ position: 'relative', ... }}> …media… {tx.layer} </div>
 *   {tx.editorEl}                 // the full-screen editor (portal)
 *   tx.add()                      // "Text" button
 *   tx.payload()                  // overlays to send ([] when none)
 */
export default function useStoryText() {
    const frameRef = useRef(null)
    const frameSize = useRef({ w: 390, h: 693 })
    const roRef = useRef(null)
    const [overlays, setOverlays] = useState([])
    const [editor, setEditor] = useState(null)
    const [defaults, setDefaults] = useState(null)
    const [, setGesturing] = useState(false)

    const bindFrame = useCallback((el) => {
        roRef.current?.disconnect()
        frameRef.current = el
        if (!el) return
        const update = () => { const r = el.getBoundingClientRect(); if (r.width && r.height) frameSize.current = { w: r.width, h: r.height } }
        update()
        if (typeof ResizeObserver !== 'undefined') { roRef.current = new ResizeObserver(update); roRef.current.observe(el) }
    }, [])
    useEffect(() => () => roRef.current?.disconnect(), [])

    const ref = useRef(overlays); ref.current = overlays
    const update = useCallback((id, patch) => setOverlays(p => p.map(o => (o.id === id ? { ...o, ...patch } : o))), [])
    const remove = useCallback((id) => setOverlays(p => p.filter(o => o.id !== id)), [])
    const edit = useCallback((id) => setEditor({ initial: ref.current.find(o => o.id === id) || null }), [])
    const add = useCallback(() => setEditor({ initial: null }), [])

    const finish = (o, d) => {
        const initial = editor?.initial
        setEditor(null)
        if (!o) { if (initial) remove(initial.id); return }
        if (d) setDefaults(d)
        setOverlays(p => (initial ? p.map(x => (x.id === initial.id ? o : x)) : [...p, o]))
    }

    const layer = (
        <OverlayLayer overlays={overlays} frameRef={frameRef} hiddenId={editor?.initial?.id ?? null}
            onUpdate={update} onRemove={remove} onEdit={edit} onGesture={setGesturing} />
    )
    const editorEl = editor ? createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 4650 }}>
            <TextEditor key={editor.initial?.id ?? 'new'} initial={editor.initial} defaults={defaults}
                frameW={frameSize.current.w} frameH={frameSize.current.h} onDone={finish} onCancel={() => setEditor(null)} />
        </div>, document.body) : null

    const payload = () => overlays.map(o => ({ ...o, frame_w: Math.round(frameSize.current.w), frame_h: Math.round(frameSize.current.h) }))
    return { bindFrame, frameRef, overlays, layer, editorEl, add, payload, count: overlays.length }
}

/** Read-only text on a story in the viewer. Everything scales with the frame's width. */
export function StoryTextLayer({ overlays }) {
    const wrap = useRef(null)
    const [w, setW] = useState(0)
    const [ready, setReady] = useState(false)
    useEffect(() => { let on = true; ensureTextFonts().then(() => on && setReady(true)); return () => { on = false } }, [])
    useEffect(() => {
        const el = wrap.current; if (!el) return undefined
        const u = () => setW(el.clientWidth); u()
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(u) : null
        ro?.observe(el); return () => ro?.disconnect()
    }, [])
    const items = (overlays || []).map(o => { try { return normalizeOverlay(o) } catch { return null } }).filter(o => o && Array.isArray(o.lines) && o.lines.length)
    return (
        <div ref={wrap} aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 8, pointerEvents: 'none', overflow: 'hidden' }}>
            {ready && w > 0 && items.map((o, i) => (
                <div key={o.id ?? i} style={{ position: 'absolute', left: `${o.cx}%`, top: `${o.cy}%`, width: o.block_w, height: o.block_h, transform: `translate(-50%, -50%) rotate(${o.rotation || 0}deg) scale(${(o.scale || 1) * (w / o.frame_w)})`, transformOrigin: 'center' }}>
                    <OverlayBlock overlay={o} />
                </div>
            ))}
        </div>
    )
}

import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { RiCloseLine, RiImageAddLine, RiFontSize2, RiLoader4Line, RiMusic2Fill, RiShoppingBag3Line } from 'react-icons/ri'
import { MusicPicker, ProductPicker } from './StoryPickers'
import useStoryText from './useStoryText'

const COLORS = ['#ff5c00', '#e11d48', '#7c3aed', '#2563eb', '#059669', '#d97706', '#0f172a', '#db2777']

/** Average colour of an image file (used for the story ring). Falls back to orange. */
function averageColor(file) {
    return new Promise((resolve) => {
        try {
            const url = URL.createObjectURL(file)
            const img = new Image()
            img.onload = () => {
                try {
                    const c = document.createElement('canvas'); c.width = c.height = 16
                    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 16, 16)
                    const d = ctx.getImageData(0, 0, 16, 16).data
                    let r = 0, g = 0, b = 0, n = 0
                    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++ }
                    const hex = (v) => Math.round(v / n).toString(16).padStart(2, '0')
                    resolve(`#${hex(r)}${hex(g)}${hex(b)}`)
                } catch { resolve('#ff5c00') } finally { URL.revokeObjectURL(url) }
            }
            img.onerror = () => { URL.revokeObjectURL(url); resolve('#ff5c00') }
            img.src = url
        } catch { resolve('#ff5c00') }
    })
}

export default function StoryCreator({ onClose, onPosted }) {
    const [mode, setMode] = useState('pick')        // pick | text | media
    const [file, setFile] = useState(null)
    const [preview, setPreview] = useState(null)
    const [text, setText] = useState('')
    const [caption, setCaption] = useState('')
    const [bg, setBg] = useState(COLORS[0])
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const [sound, setSound] = useState(null)
    const [products, setProducts] = useState([])
    const [sheet, setSheet] = useState(null)   // 'music' | 'products'
    const tx = useStoryText()
    const fileRef = useRef(null)

    const pick = (e) => {
        const f = e.target.files?.[0]; e.target.value = ''
        if (!f) return
        if (!/^(image|video)\//.test(f.type)) { setErr('Pick a photo or a video.'); return }
        if (f.size > 30 * 1024 * 1024) { setErr('That file is too big (max 30MB).'); return }
        setErr(''); setFile(f); setPreview(URL.createObjectURL(f)); setMode('media')
    }

    const post = async () => {
        if (busy) return
        setBusy(true); setErr('')
        try {
            const fd = new FormData()
            if (mode === 'media' && file) {
                fd.append('media', file)
                if (caption.trim()) fd.append('caption', caption.trim())
                if (file.type.startsWith('image')) fd.append('bg_color', await averageColor(file))
            } else {
                fd.append('text', text.trim()); fd.append('bg_color', bg)
            }
            if (mode === 'media' && tx.count) fd.append('overlays', JSON.stringify(tx.payload()))
            if (sound) fd.append('sound_id', sound.id)
            if (products.length) fd.append('product_ids', JSON.stringify(products.map(p => p.id)))
            await axios.post('/api/stories', fd)
            onPosted?.(); onClose()
        } catch (e) {
            setErr(e.response?.data?.message || e.response?.data?.errors?.media?.[0] || 'Could not post your story. Try again.')
        } finally { setBusy(false) }
    }

    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 4000, background: mode === 'text' ? bg : '#000', display: 'flex', flexDirection: 'column', transition: 'background .2s' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'max(14px, env(safe-area-inset-top)) 14px 10px' }}>
                <button onClick={onClose} aria-label="Close" style={btn}><RiCloseLine size={22} style={{ display: 'block' }} /></button>
                {mode !== 'pick' && (
                    <button onClick={post} disabled={busy || (mode === 'text' && !text.trim())}
                        style={{ height: 40, padding: '0 22px', borderRadius: 999, border: 'none', background: '#fff', color: '#000', fontWeight: 800, fontSize: 14, cursor: 'pointer', opacity: busy || (mode === 'text' && !text.trim()) ? 0.5 : 1 }}>
                        {busy ? <RiLoader4Line className="animate-spin" size={18} /> : 'Share story'}
                    </button>
                )}
            </div>

            {mode === 'pick' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>
                    <h2 style={{ color: '#fff', margin: 0, fontSize: 22 }}>Add to your story</h2>
                    <p style={{ color: 'rgba(255,255,255,0.55)', margin: '0 0 8px', fontSize: 14, textAlign: 'center' }}>Stories disappear after 24 hours.</p>
                    <button onClick={() => fileRef.current?.click()} style={big}><RiImageAddLine size={22} /> Photo or video</button>
                    <button onClick={() => setMode('text')} style={big}><RiFontSize2 size={22} /> Text</button>
                    <input ref={fileRef} type="file" accept="image/*,video/*" onChange={pick} style={{ display: 'none' }} />
                </div>
            )}

            {mode === 'text' && (
                <>
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
                        <textarea autoFocus value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="Type a status"
                            style={{ width: '100%', background: 'none', border: 'none', outline: 'none', resize: 'none', textAlign: 'center', color: '#fff', fontSize: 28, fontWeight: 700, lineHeight: 1.3, height: 220 }} />
                    </div>
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', padding: '10px 14px calc(env(safe-area-inset-bottom) + 18px)' }}>
                        {COLORS.map(c => <button key={c} onClick={() => setBg(c)} aria-label={`Colour ${c}`} style={{ width: 30, height: 30, borderRadius: '50%', background: c, border: c === bg ? '3px solid #fff' : '2px solid rgba(255,255,255,0.35)', cursor: 'pointer', padding: 0 }} />)}
                    </div>
                </>
            )}

            {mode === 'media' && preview && (
                <>
                    <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {/* 9:16 frame: your text is placed on this, exactly like the viewer shows it */}
                        <div ref={tx.bindFrame} style={{ position: 'relative', height: '100%', maxWidth: '100%', aspectRatio: '9 / 16', background: '#000', overflow: 'hidden', borderRadius: 14 }}>
                            {file?.type.startsWith('video')
                                ? <video src={preview} controls playsInline style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                : <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
                            {tx.layer}
                        </div>
                    </div>
                    <div style={{ padding: '10px 14px calc(env(safe-area-inset-bottom) + 14px)' }}>
                        <textarea value={caption} onChange={e => setCaption(e.target.value)} maxLength={1000} rows={2} placeholder="Add a caption…"
                            style={{ width: '100%', minHeight: 46, maxHeight: 110, resize: 'none', borderRadius: 22, padding: '12px 18px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.1)', color: '#fff', fontSize: 16, outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }} />
                        {caption.length > 800 && <div style={{ textAlign: 'right', fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 4 }}>{caption.length}/1000</div>}
                    </div>
                </>
            )}
            {mode !== 'pick' && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '0 14px calc(env(safe-area-inset-bottom) + 10px)', justifyContent: 'center' }}>
                    {mode === 'media' && <button onClick={tx.add} style={chip(tx.count > 0)}><RiFontSize2 size={16} /> Text</button>}
                    <button onClick={() => setSheet('music')} style={chip(!!sound)}><RiMusic2Fill size={16} /> {sound ? `${sound.title}` : 'Add music'}</button>
                    <button onClick={() => setSheet('products')} style={chip(products.length > 0)}><RiShoppingBag3Line size={16} /> {products.length ? `${products.length} product${products.length > 1 ? 's' : ''}` : 'Tag products'}</button>
                    {sound && <button onClick={() => setSound(null)} style={chip(false)} aria-label="Remove music"><RiCloseLine size={16} /></button>}
                </div>
            )}
            {sheet === 'music' && <MusicPicker onClose={() => setSheet(null)} onPick={(s) => { setSound(s); setSheet(null) }} />}
            {sheet === 'products' && <ProductPicker selected={products} onChange={setProducts} onClose={() => setSheet(null)} />}
            {err && <p style={{ position: 'absolute', bottom: 80, left: 0, right: 0, textAlign: 'center', color: '#fecaca', fontSize: 13, margin: 0 }}>{err}</p>}
        {tx.editorEl}
        </div>,
        document.body
    )
}
const btn = { width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0 }
const big = { width: '100%', maxWidth: 320, height: 54, borderRadius: 999, border: '1px solid rgba(255,255,255,0.18)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 16, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10, cursor: 'pointer' }

const chip = (on) => ({ height: 36, maxWidth: 220, padding: '0 14px', borderRadius: 999, border: 'none', background: on ? '#ff5c00' : 'rgba(255,255,255,0.16)', color: '#fff', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })

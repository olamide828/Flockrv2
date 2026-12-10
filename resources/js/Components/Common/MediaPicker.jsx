import { useEffect, useMemo, useRef, useState } from 'react'
import { RiAddLine, RiCloseLine, RiPlayFill } from 'react-icons/ri'
import MediaLightbox from '@/Components/Chat/MediaLightbox'

/**
 * Photo/video picker with real previews: thumbnails you can remove, and tap-to-open in your own MediaLightbox.
 * `files` is an array of File; the parent owns it. Reusable for returns, disputes, reports…
 */
export default function MediaPicker({ files, onChange, max = 5, required = false, label = 'Add photo or video' }) {
    const input = useRef(null)
    const [open, setOpen] = useState(null)
    const items = useMemo(() => files.map((f, i) => ({
        id: `local-${i}`, media_url: URL.createObjectURL(f), media_type: f.type.startsWith('video/') ? 'video' : 'image',
        sender_id: -1, created_at: new Date().toISOString(), body: null,
    })), [files])
    useEffect(() => () => items.forEach(it => URL.revokeObjectURL(it.media_url)), [items])

    const add = (list) => onChange([...files, ...Array.from(list || [])].slice(0, max))
    const remove = (i) => onChange(files.filter((_, k) => k !== i))

    return (
        <div>
            <input ref={input} type="file" accept="image/*,video/*" multiple hidden onChange={e => { add(e.target.files); e.target.value = '' }} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {items.map((it, i) => (
                    <div key={it.id} style={{ position: 'relative', width: 76, height: 76, borderRadius: 12, overflow: 'hidden', background: '#222', flexShrink: 0 }}>
                        <button type="button" onClick={() => setOpen(i)} aria-label="Preview" style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%', height: '100%' }}>
                            {it.media_type === 'video'
                                ? <video src={it.media_url + '#t=0.1'} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
                                : <img src={it.media_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                            {it.media_type === 'video' && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.25)' }}><RiPlayFill size={26} color="#fff" /></span>}
                        </button>
                        <button type="button" onClick={() => remove(i)} aria-label="Remove" style={{ position: 'absolute', top: 3, right: 3, width: 20, height: 20, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.7)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><RiCloseLine size={13} /></button>
                    </div>
                ))}
                {files.length < max && (
                    <button type="button" onClick={() => input.current?.click()} style={{ width: 76, height: 76, borderRadius: 12, border: '1px dashed rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.75)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, cursor: 'pointer', flexShrink: 0 }}>
                        <RiAddLine size={22} /><span style={{ fontSize: 10.5, fontWeight: 600 }}>{required && !files.length ? 'Required' : 'Add'}</span>
                    </button>
                )}
            </div>
            <p style={{ margin: '8px 2px 0', fontSize: 11.5, color: 'rgba(255,255,255,0.4)' }}>{label}. Tap a thumbnail to preview.</p>
            {open !== null && <MediaLightbox mediaMessages={items} startIndex={open} senderName="Preview" canDeleteMsg={() => false} fmtTime={() => ''} onReply={() => {}} onDelete={() => {}} onClose={() => setOpen(null)} />}
        </div>
    )
}

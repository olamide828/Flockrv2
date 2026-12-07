import { useState } from 'react'
import { createPortal } from 'react-dom'
import { usePage } from '@inertiajs/react'
import { RiCloseLine, RiLink, RiCheckLine, RiWhatsappLine, RiShareForwardLine } from 'react-icons/ri'
import SharePanel, { recordExternalShare } from './SharePanel'

/**
 * Share sheet for community posts: your story, suggested people, search, then copy link / WhatsApp / system share.
 * Same props as the old PostShareSheet: { post, onClose }  + optional onShared(count).
 */
export default function PostShareSheetV2({ post, onClose, onShared }) {
    const { auth } = usePage().props
    const [copied, setCopied] = useState(false)
    const url = typeof window !== 'undefined' ? `${window.location.origin}/community/posts/${post.id}` : `/community/posts/${post.id}`
    const count = () => { if (auth?.user) recordExternalShare('post', post.id, onShared) }
    const copy = async () => { try { await navigator.clipboard.writeText(url) } catch {} ; count(); setCopied(true); setTimeout(() => setCopied(false), 2000) }
    const canNative = typeof navigator !== 'undefined' && !!navigator.share
    const btn = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontSize: 11, cursor: 'pointer', flexShrink: 0 }
    const circle = (bg, c) => ({ width: 52, height: 52, borderRadius: 16, background: bg, color: c, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' })

    return createPortal(
        <>
            <div onClick={(e) => { e.stopPropagation(); onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 3900, background: 'rgba(0,0,0,0.55)' }} />
            <div onClick={e => e.stopPropagation()} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 3910, background: 'rgba(18,18,18,0.98)', borderRadius: '20px 20px 0 0', borderTop: '1px solid rgba(255,255,255,0.08)', color: '#fff', paddingBottom: 'env(safe-area-inset-bottom)', maxHeight: '85vh', overflowY: 'auto' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px 12px' }}>
                    <strong style={{ fontSize: 15 }}>Share post</strong>
                    <button onClick={onClose} aria-label="Close" style={{ width: 30, height: 30, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><RiCloseLine size={18} /></button>
                </div>
                {auth?.user && <SharePanel type="post" id={post.id} onShared={onShared} />}
                {auth?.user && <div style={{ padding: '2px 16px 8px', color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>SHARE TO</div>}
                <div style={{ display: 'flex', gap: 18, padding: '0 16px 22px', overflowX: 'auto', scrollbarWidth: 'none' }}>
                    <button style={btn} onClick={copy}><span style={circle('rgba(255,107,53,0.14)', '#FF6B35')}>{copied ? <RiCheckLine size={24} /> : <RiLink size={24} />}</span>{copied ? 'Copied!' : 'Copy link'}</button>
                    <button style={btn} onClick={() => { count(); window.open(`https://wa.me/?text=${encodeURIComponent(url)}`, '_blank', 'noopener,noreferrer') }}><span style={circle('rgba(37,211,102,0.14)', '#25D366')}><RiWhatsappLine size={24} /></span>WhatsApp</button>
                    {canNative && <button style={btn} onClick={() => navigator.share({ url, title: 'Flockr' }).then(count).catch(() => {})}><span style={circle('rgba(255,255,255,0.08)', '#fff')}><RiShareForwardLine size={24} /></span>More</button>}
                </div>
            </div>
        </>, document.body)
}

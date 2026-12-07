import { useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { RiCloseLine, RiFontSize2, RiShoppingBag3Line, RiLoader4Line, RiPlayCircleFill } from 'react-icons/ri'
import useStoryText from './useStoryText'
import { ProductPicker } from './StoryPickers'

/**
 * Preview before someone else's video / post goes on MY story:
 * add your own text on top and tag your own products, so the story carries your words and shop.
 * item: { type:'video'|'post', id, thumbnail, title, owner }
 */
export default function StoryShareComposer({ item, onClose, onDone }) {
    const tx = useStoryText()
    const [products, setProducts] = useState([])
    const [sheet, setSheet] = useState(false)
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')

    const post = async () => {
        if (busy) return
        setBusy(true); setErr('')
        try {
            const r = await axios.post('/api/share/story', {
                type: item.type, id: item.id,
                overlays: tx.count ? JSON.stringify(tx.payload()) : undefined,
                product_ids: products.length ? JSON.stringify(products.map(p => p.id)) : undefined,
            })
            onDone?.(r.data)
            onClose()
        } catch (e) { setErr(e.response?.data?.message || "Can't share this to your story."); setBusy(false) }
    }

    return createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 4600, background: '#000', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'max(14px, env(safe-area-inset-top)) 14px 10px' }}>
                <button onClick={onClose} aria-label="Close" style={ib}><RiCloseLine size={22} /></button>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={tx.add} style={ib} aria-label="Add text"><RiFontSize2 size={20} /></button>
                    <button onClick={() => setSheet(true)} style={{ ...ib, background: products.length ? '#ff5c00' : ib.background }} aria-label="Tag products"><RiShoppingBag3Line size={20} /></button>
                </div>
            </div>

            <div style={{ flex: 1, minHeight: 0, position: 'relative', margin: '0 auto', width: '100%', maxWidth: 480 }}>
                <div ref={tx.bindFrame} style={{ position: 'absolute', inset: '0 12px', borderRadius: 22, overflow: 'hidden', background: 'linear-gradient(160deg,#1f1f1f,#0c0c0c)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {item.thumbnail ? <img src={item.thumbnail} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.95 }} /> : <p style={{ color: '#fff', padding: 28, fontSize: 18, textAlign: 'center', overflowWrap: 'anywhere' }}>{item.title}</p>}
                    {item.type === 'video' && <RiPlayCircleFill size={56} color="rgba(255,255,255,0.85)" style={{ position: 'absolute' }} />}
                    <div style={{ position: 'absolute', left: 12, bottom: 12, right: 12, color: '#fff', fontSize: 13, fontWeight: 700, textShadow: '0 1px 6px #000' }}>{item.owner?.name ? `@${item.owner.username || item.owner.name}` : ''}</div>
                    {tx.layer}
                </div>
                {tx.editorEl}
            </div>

            <div style={{ padding: '12px 16px calc(env(safe-area-inset-bottom) + 14px)' }}>
                {err && <p style={{ color: '#fecaca', fontSize: 13, textAlign: 'center', margin: '0 0 8px' }}>{err}</p>}
                {products.length > 0 && <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: 'center', margin: '0 0 8px' }}>{products.length} product{products.length > 1 ? 's' : ''} tagged</p>}
                <button onClick={post} disabled={busy} style={{ width: '100%', height: 50, borderRadius: 999, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer', opacity: busy ? 0.6 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    {busy ? <RiLoader4Line className="animate-spin" size={20} /> : 'Share to your story'}
                </button>
            </div>
            {sheet && <ProductPicker selected={products} onChange={setProducts} onClose={() => setSheet(false)} />}
        </div>, document.body)
}
const ib = { width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, lineHeight: 0 }

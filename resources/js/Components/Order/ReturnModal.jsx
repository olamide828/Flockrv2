import { useState } from 'react'
import axios from 'axios'
import MediaPicker from '@/Components/Common/MediaPicker'

/** Buyer asks to return an order: pick a reason (only the ones this product's policy allows), describe it, add proof. */
export default function ReturnModal({ order, eligibility, onClose, onDone }) {
    const reasons = eligibility.reasons || []
    const [reason, setReason] = useState(reasons[0]?.code || '')
    const [text, setText] = useState('')
    const [files, setFiles] = useState([])
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const r = reasons.find(x => x.code === reason)
    const proofMissing = r?.proof && files.length === 0
    const ok = reason && text.trim().length >= 5 && !proofMissing

    const submit = async () => {
        setBusy(true); setErr('')
        const fd = new FormData()
        fd.append('reason', reason); fd.append('description', text.trim())
        files.forEach(f => f.type.startsWith('video/') ? fd.append('video', f) : fd.append('photos[]', f))
        try { const { data } = await axios.post(`/api/orders/${order.id}/returns`, fd); onDone(data.message) }
        catch (e) { setErr(e?.response?.data?.message || Object.values(e?.response?.data?.errors || {})[0]?.[0] || 'Could not send your request.'); setBusy(false) }
    }

    return (
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 8000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '92dvh', overflowY: 'auto', background: '#141414', borderRadius: '22px 22px 0 0', padding: '20px 18px calc(20px + env(safe-area-inset-bottom))', border: '1px solid rgba(255,255,255,0.08)' }}>
                <h3 style={{ margin: '0 0 4px', color: '#fff', fontSize: 18 }}>Request a return</h3>
                <p style={{ margin: '0 0 14px', color: 'rgba(255,255,255,0.5)', fontSize: 13 }}>{eligibility.policy?.summary}</p>
                {eligibility.safety_net && <p style={{ margin: '0 0 12px', padding: 10, borderRadius: 10, background: 'rgba(245,158,11,0.1)', color: '#F59E0B', fontSize: 12.5 }}>You already confirmed this order, so only wrong or damaged items can still be returned (for 24 hours).</p>}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {reasons.map(x => (
                        <button key={x.code} type="button" onClick={() => setReason(x.code)} style={{ textAlign: 'left', padding: '12px 14px', borderRadius: 12, cursor: 'pointer', border: reason === x.code ? '1.5px solid #ff5c00' : '1px solid rgba(255,255,255,0.1)', background: reason === x.code ? 'rgba(255,92,0,0.1)' : 'rgba(255,255,255,0.04)', color: '#fff', fontWeight: 600, fontSize: 14 }}>{x.label}</button>
                    ))}
                </div>

                <textarea value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={3} placeholder="Tell the seller what happened…" style={{ width: '100%', marginTop: 14, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: 14, resize: 'none', boxSizing: 'border-box' }} />

                <div style={{ marginTop: 14 }}>
                    <MediaPicker files={files} onChange={setFiles} required={!!r?.proof} label={r?.proof ? 'Photo or video of the problem (required)' : 'Photos or video (optional)'} />
                </div>

                <p style={{ margin: '14px 0 0', fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.5 }}>
                    The seller's payment is paused while we sort this out. {r?.fault === false ? 'For this reason you cover the cost of sending it back and the original delivery fee isn\'t refunded.' : 'If the item is faulty or wrong, the seller covers return delivery and you get everything back.'}
                </p>
                {err && <p style={{ color: '#fca5a5', fontSize: 13, margin: '10px 0 0' }}>{err}</p>}
                <button type="button" disabled={!ok || busy} onClick={submit} style={{ width: '100%', marginTop: 14, padding: 14, borderRadius: 14, border: 'none', background: ok ? '#ff5c00' : 'rgba(255,255,255,0.1)', color: ok ? '#fff' : 'rgba(255,255,255,0.4)', fontWeight: 800, fontSize: 15, cursor: ok ? 'pointer' : 'not-allowed' }}>{busy ? 'Sending…' : 'Send return request'}</button>
                <button type="button" onClick={onClose} style={{ width: '100%', marginTop: 6, padding: 12, background: 'none', border: 'none', color: 'rgba(255,255,255,0.55)', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>Close</button>
            </div>
        </div>
    )
}

import { useState } from 'react'
import axios from 'axios'

const LABEL = {
    awaiting_seller: ['Waiting for the seller', '#F59E0B'],
    approved:        ['Return approved — send it back', '#3B82F6'],
    in_transit:      ['Item on its way back', '#8B5CF6'],
    escalated:       ['With Flockr to decide', '#F59E0B'],
    refunded:        ['Refunded', '#10B981'],
    cancelled:       ['Return cancelled', '#9CA3AF'],
    expired:         ['Return expired', '#9CA3AF'],
    closed:          ['Closed', '#9CA3AF'],
}
const left = (iso) => {
    if (!iso) return ''
    const ms = new Date(iso) - Date.now()
    if (ms <= 0) return 'now'
    const h = Math.floor(ms / 3600000)
    return h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} hours` : 'less than an hour'
}

/** The return, as the buyer or the seller sees it, with the buttons for their next step. */
export default function ReturnPanel({ ret, isBuyer, isSeller, onChanged, onOpenThread, showToast }) {
    const [busy, setBusy] = useState(null)
    const [note, setNote] = useState('')
    const [declining, setDeclining] = useState(false)
    const [tracking, setTracking] = useState('')
    const c = ret?.case
    if (!c) return null
    const [label, color] = LABEL[c.status] || [c.status, '#9CA3AF']

    const act = async (path, body, okMsg) => {
        setBusy(path)
        try { const { data } = await axios.post(`/api/returns/${c.id}/${path}`, body || {}); showToast?.(okMsg || data.message, 'success'); onChanged() }
        catch (e) { showToast?.(e?.response?.data?.message || 'Something went wrong.') }
        setBusy(null)
    }
    const btn = (bg, fg = '#fff') => ({ width: '100%', padding: 13, borderRadius: 14, border: bg === 'none' ? '1px solid rgba(255,255,255,0.15)' : 'none', background: bg, color: fg, fontWeight: 700, fontSize: 14, cursor: 'pointer' })

    return (
        <div style={{ padding: 16, borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: `1px solid ${color}55` }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ color: '#fff', fontWeight: 800, fontSize: 15 }}>Return · {c.reason_label}</span>
                <span style={{ color, fontWeight: 700, fontSize: 12 }}>{label}</span>
            </div>
            <p style={{ margin: '8px 0 0', color: 'rgba(255,255,255,0.6)', fontSize: 13, lineHeight: 1.5 }}>“{c.description}”</p>

            {c.status === 'awaiting_seller' && <p style={{ margin: '10px 0 0', color: 'rgba(255,255,255,0.55)', fontSize: 12.5 }}>The seller has {left(c.seller_deadline_at)} left to answer. If they don't, Flockr decides.</p>}
            {c.status === 'approved' && <p style={{ margin: '10px 0 0', color: 'rgba(255,255,255,0.55)', fontSize: 12.5 }}>Send it back within {left(c.ship_back_deadline_at)}. {c.shipping_by === 'seller' ? 'The seller covers return delivery.' : 'You cover return delivery.'}{c.seller_note ? ` Seller says: “${c.seller_note}”` : ''}</p>}
            {c.status === 'in_transit' && c.tracking && <p style={{ margin: '10px 0 0', color: 'rgba(255,255,255,0.55)', fontSize: 12.5 }}>Tracking: {c.tracking}</p>}
            {c.status === 'refunded' && c.refund_amount != null && <p style={{ margin: '10px 0 0', color: '#10B981', fontSize: 13, fontWeight: 700 }}>₦{Number(c.refund_amount).toLocaleString()} refunded</p>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                {isSeller && c.status === 'awaiting_seller' && !declining && (<>
                    <button style={btn('#10B981')} disabled={!!busy} onClick={() => act('accept')}>Accept return</button>
                    <button style={btn('none')} onClick={() => setDeclining(true)}>Decline</button>
                </>)}
                {isSeller && declining && (<>
                    <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={500} placeholder="Why are you declining? Flockr will read this." style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: 14, resize: 'none', boxSizing: 'border-box' }} />
                    <button style={btn('#EF4444')} disabled={note.trim().length < 5 || !!busy} onClick={() => act('reject', { note })}>Send to Flockr</button>
                    <button style={btn('none')} onClick={() => setDeclining(false)}>Back</button>
                </>)}
                {isSeller && ['approved', 'in_transit'].includes(c.status) && <button style={btn('#10B981')} disabled={!!busy} onClick={() => act('received')}>I received the item — refund the buyer</button>}

                {isBuyer && c.status === 'approved' && (<>
                    <input value={tracking} onChange={e => setTracking(e.target.value)} placeholder="Tracking number (optional)" style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: 14, boxSizing: 'border-box' }} />
                    <button style={btn('#3B82F6')} disabled={!!busy} onClick={() => act('shipped', { tracking })}>I've sent it back</button>
                </>)}
                {isBuyer && ['awaiting_seller', 'approved'].includes(c.status) && <button style={btn('none')} disabled={!!busy} onClick={() => act('cancel')}>Cancel return</button>}
                <button style={btn('none')} onClick={onOpenThread}>View conversation & evidence</button>
            </div>
        </div>
    )
}

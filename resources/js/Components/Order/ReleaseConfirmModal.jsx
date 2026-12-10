import { useState } from 'react'

/** "Release ₦X to @seller?" — the buyer must tick that they checked the item before money moves. */
export default function ReleaseConfirmModal({ amount, sellerName, busy, onConfirm, onClose }) {
    const [checked, setChecked] = useState(false)
    return (
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 8000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 400, background: '#161616', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 22, padding: 22 }}>
                <h3 style={{ margin: '0 0 8px', color: '#fff', fontSize: 18 }}>Release ₦{Number(amount).toLocaleString()} to @{sellerName}?</h3>
                <p style={{ margin: '0 0 16px', color: 'rgba(255,255,255,0.65)', fontSize: 14, lineHeight: 1.55 }}>You confirm your item arrived and is correct. This will close your return window and send money to the seller immediately.</p>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.05)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} style={{ width: 18, height: 18, marginTop: 1, accentColor: '#10B981', flexShrink: 0 }} />
                    <span style={{ color: '#fff', fontSize: 14, fontWeight: 600 }}>I have checked my item and it is correct</span>
                </label>
                <button type="button" disabled={!checked || busy} onClick={onConfirm} style={{ width: '100%', marginTop: 16, padding: 14, borderRadius: 14, border: 'none', background: checked ? '#10B981' : 'rgba(255,255,255,0.1)', color: checked ? '#fff' : 'rgba(255,255,255,0.4)', fontWeight: 800, fontSize: 15, cursor: checked && !busy ? 'pointer' : 'not-allowed' }}>{busy ? 'Releasing…' : 'Yes, Release Money'}</button>
                <button type="button" onClick={onClose} style={{ width: '100%', marginTop: 8, padding: 12, borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: 'none', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>No, I have an issue</button>
            </div>
        </div>
    )
}

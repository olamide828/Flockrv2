import { useEffect, useState } from 'react'
import axios from 'axios'
import { RiArrowGoBackLine } from 'react-icons/ri'

/** Short return policy for the products being viewed / bought. Renders nothing until it loads. */
export default function ReturnPolicyNote({ productIds = [], style }) {
    const key = productIds.filter(Boolean).join(',')
    const [p, setP] = useState(null)
    useEffect(() => {
        if (!key) return
        let on = true
        axios.get('/api/return-policy', { params: { products: key } }).then(({ data }) => { if (on && data?.summary) setP(data) }).catch(() => {})
        return () => { on = false }
    }, [key])
    if (!p) return null
    return (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', ...style }}>
            <RiArrowGoBackLine size={16} color="#ff8a4d" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ fontSize: 12.5, lineHeight: 1.5, color: 'rgba(255,255,255,0.65)' }}>
                <strong style={{ color: '#fff' }}>Returns:</strong> {p.summary}
            </div>
        </div>
    )
}

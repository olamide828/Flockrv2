import { useEffect, useState } from 'react'
import axios from 'axios'
import DobForm from './DobForm'

/** Birthday field for Settings → Profile. Saves on its own (separate from the profile form). */
export default function BirthdaySetting() {
    const [v, setV] = useState(null)
    const [state, setState] = useState('idle') // idle | saving | saved | error
    const [err, setErr] = useState('')
    useEffect(() => {
        axios.get('/api/birthday').then(({ data }) => { if (data.enabled) setV({ month: data.month, day: data.day, year: data.year, public: data.public }) }).catch(() => {})
    }, [])
    if (!v) return null
    const ok = !!(v.month && v.day) || (!v.month && !v.day)
    const save = async () => {
        setState('saving'); setErr('')
        try { await axios.put('/api/birthday', { month: v.month, day: v.day, year: v.year, public: v.public }); setState('saved'); setTimeout(() => setState('idle'), 2000) }
        catch (e) { setErr(e?.response?.data?.message || 'Could not save.'); setState('error') }
    }
    return (
        <div style={{ marginTop: 6 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.8)', marginBottom: 8 }}>Birthday <span style={{ fontWeight: 500, color: 'rgba(255,255,255,0.4)' }}>(optional)</span></label>
            <DobForm value={v} onChange={setV} />
            {err && <p style={{ color: '#fca5a5', fontSize: 12.5, margin: '10px 0 0' }}>{err}</p>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button type="button" onClick={save} disabled={!ok || state === 'saving'} style={{ padding: '10px 18px', borderRadius: 12, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 700, fontSize: 13.5, cursor: ok ? 'pointer' : 'not-allowed', opacity: ok ? 1 : 0.5 }}>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved ✓' : 'Save birthday'}</button>
                {(v.month || v.day) && <button type="button" onClick={() => setV({ ...v, month: null, day: null, year: null })} style={{ padding: '10px 14px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', background: 'none', color: 'rgba(255,255,255,0.7)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}>Remove</button>}
            </div>
            {!v.month && !v.day && <p style={{ margin: '8px 0 0', fontSize: 11.5, color: 'rgba(255,255,255,0.35)' }}>To remove your birthday, press Remove then Save birthday.</p>}
        </div>
    )
}

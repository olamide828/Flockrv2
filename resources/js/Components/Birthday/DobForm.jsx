import { useState } from 'react'
import { createPortal } from 'react-dom'
import { MONTHS, daysIn } from '@/lib/zodiac'

const sel = { flex: 1, minWidth: 0, padding: '12px 10px', borderRadius: 12, background: 'var(--flockr-card, #161616)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: 14, outline: 'none' }

/** Month + day (required together), year optional, and the "who can see it" switch. Includes the Learn more panel. */
export default function DobForm({ value, onChange, requireYear = false }) {
    const [more, setMore] = useState(false)
    const v = value
    const set = (patch) => onChange({ ...v, ...patch })
    const maxDay = daysIn(v.month, v.year)
    const years = Array.from({ length: 100 }, (_, i) => new Date().getFullYear() - 13 - i)

    return (
        <div>
            <div style={{ display: 'flex', gap: 8 }}>
                <select aria-label="Month" value={v.month || ''} onChange={e => set({ month: e.target.value ? +e.target.value : null, day: v.day && +e.target.value && v.day > daysIn(+e.target.value, v.year) ? null : v.day })} style={{ ...sel, flex: 1.6 }}>
                    <option value="">Month</option>
                    {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
                <select aria-label="Day" value={v.day || ''} onChange={e => set({ day: e.target.value ? +e.target.value : null })} style={sel}>
                    <option value="">Day</option>
                    {Array.from({ length: maxDay }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
                <select aria-label="Year (optional)" value={v.year || ''} onChange={e => set({ year: e.target.value ? +e.target.value : null })} style={sel}>
                    <option value="">{requireYear ? 'Year *' : 'Year'}</option>
                    {years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
            </div>
            <p style={{ margin: '6px 2px 0', fontSize: 11.5, color: 'rgba(255,255,255,0.4)' }}>{requireYear ? 'Your birth year is never shown to anyone.' : 'Add your year so we can keep content suitable for your age. It is never shown to anyone.'}</p>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={v.public !== false} onChange={e => set({ public: e.target.checked })} style={{ width: 18, height: 18, accentColor: '#ff5c00' }} />
                <span style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.85)' }}>Let my followers know on my birthday</span>
            </label>

            <button type="button" onClick={() => setMore(true)} style={{ marginTop: 14, background: 'none', border: 'none', padding: 0, color: '#ff8a4d', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Learn more about this</button>
            {more && <LearnMoreSheet onClose={() => setMore(false)} />}
        </div>
    )
}

/** Bottom sheet: why we ask, what stays private, and the Privacy Policy. */
export function LearnMoreSheet({ onClose }) {
    return createPortal(
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 9000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 460, maxHeight: '85dvh', overflowY: 'auto', background: '#141414', borderRadius: '24px 24px 0 0', padding: '12px 20px calc(22px + env(safe-area-inset-bottom))', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ width: 40, height: 4, borderRadius: 4, background: 'rgba(255,255,255,0.2)', margin: '0 auto 16px' }} />
                <h3 style={{ margin: '0 0 12px', color: '#fff', fontSize: 18 }}>Why we ask for your birthday</h3>
                <p style={{ margin: '0 0 14px', color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 1.6 }}>We use it for two things. First, to celebrate you: on the day we greet you, show a short recap of your time on Flockr, and, if you allow it, tell the people who follow you so they can say happy birthday. Second, to keep Flockr suitable for your age: your age decides which videos and products we show you, so younger people don't see things meant for adults.</p>
                <p style={{ margin: '0 0 6px', color: '#fff', fontWeight: 700, fontSize: 14 }}>What stays private</p>
                <ul style={{ margin: '0 0 14px', paddingLeft: 18, color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 1.7 }}>
                    <li>Your birth year is never shown to anyone.</li>
                    <li>Others only see 🎂 next to your name on the day itself, never your date.</li>
                    <li>We never sell it or use it for ads.</li>
                    <li>You can correct it any time in Settings.</li>
                </ul>
                <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ display: 'block', textAlign: 'center', padding: 13, borderRadius: 14, background: 'rgba(255,255,255,0.1)', color: '#fff', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>Read our Privacy Policy</a>
                <button type="button" onClick={onClose} style={{ width: '100%', marginTop: 8, padding: 13, borderRadius: 14, border: 'none', background: '#ff5c00', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>Got it</button>
            </div>
        </div>, document.body)
}

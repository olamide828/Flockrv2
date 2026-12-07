import { useEffect, useRef, useState } from 'react'

/** App-wide "No internet connection" / "Back online" pill. Mounted once in app.jsx so it shows on every page. */
export default function NetworkStatus() {
    const [state, setState] = useState(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'ok')
    const was = useRef(state === 'offline')
    const timer = useRef(null)

    useEffect(() => {
        const off = () => { was.current = true; clearTimeout(timer.current); setState('offline') }
        const on = () => {
            if (!was.current) return
            was.current = false; setState('back')
            clearTimeout(timer.current); timer.current = setTimeout(() => setState('ok'), 2500)
        }
        window.addEventListener('offline', off); window.addEventListener('online', on)
        return () => { window.removeEventListener('offline', off); window.removeEventListener('online', on); clearTimeout(timer.current) }
    }, [])

    if (state === 'ok') return null
    const bad = state === 'offline'
    return (
        <div role="status" style={{ position: 'fixed', top: 'calc(10px + env(safe-area-inset-top, 0px))', left: 0, right: 0, zIndex: 10000, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 16px', borderRadius: 999, background: bad ? 'rgba(127,29,29,0.95)' : 'rgba(6,95,70,0.95)', border: `1px solid ${bad ? 'rgba(248,113,113,0.5)' : 'rgba(52,211,153,0.5)'}`, color: '#fff', fontSize: 13, fontWeight: 700, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: bad ? '#f87171' : '#34d399' }} />
                {bad ? 'No internet connection' : 'Back online'}
            </div>
        </div>
    )
}

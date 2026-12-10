import { useEffect, useRef } from 'react'
import { useToast } from '@/Components/Toast'

/** App-wide "No internet connection" / "Back online" — uses your normal Toast so it looks like every other message. */
export default function NetworkStatus() {
    const { showToast, ToastComponent } = useToast()
    const wasOffline = useRef(typeof navigator !== 'undefined' && !navigator.onLine)
    const show = useRef(showToast); show.current = showToast

    useEffect(() => {
        if (wasOffline.current) show.current('No internet connection', 'error')
        const off = () => { wasOffline.current = true; show.current('No internet connection', 'error') }
        const on = () => { if (!wasOffline.current) return; wasOffline.current = false; show.current('Back online', 'success') }
        window.addEventListener('offline', off); window.addEventListener('online', on)
        return () => { window.removeEventListener('offline', off); window.removeEventListener('online', on) }
    }, [])

    return <>{ToastComponent}</>
}

import { useEffect, useRef, useState } from 'react'
import { router } from '@inertiajs/react'
import axios from 'axios'
import MessageToast from '@/Components/MessageToast'

const chime = () => {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)()
        const o = ctx.createOscillator(), g = ctx.createGain()
        o.connect(g); g.connect(ctx.destination); o.frequency.value = 880
        g.gain.setValueAtTime(0.12, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25)
        o.start(); o.stop(ctx.currentTime + 0.25)
    } catch {}
}

/**
 * ONE incoming-message pop-up for the whole app.
 *  • Mount it once in app.jsx (outside the page layout) with `initialPage` — it then survives every navigation.
 *    <><App {...props} /><GlobalMessageToast initialPage={props.initialPage} /></>
 *  • Or, if you don't, AppLayout mounts it with `auth` (it works, but resets when the layout remounts).
 * Skips chats you archived and the chat you're looking at.
 */
export default function GlobalMessageToast({ initialPage, auth: authProp, embedded = false }) {
    const [userId, setUserId] = useState(authProp?.user?.id ?? initialPage?.props?.auth?.user?.id ?? null)
    const [toast, setToast] = useState(null)
    const timer = useRef(null)

    useEffect(() => { if (!embedded) window.__flockrGlobalToast = true; return () => { if (!embedded) window.__flockrGlobalToast = false } }, [embedded])
    useEffect(() => { if (embedded) setUserId(authProp?.user?.id ?? null) }, [embedded, authProp?.user?.id])
    // follow login / logout without needing the page context
    useEffect(() => {
        if (embedded) return undefined
        return router.on('navigate', (e) => setUserId(e.detail.page.props?.auth?.user?.id ?? null))
    }, [embedded])

    useEffect(() => {
        if (!userId || !window.Echo) return undefined
        const channel = window.Echo.private(`App.Models.User.${userId}`)
        const handler = async (e) => {
            if (embedded && window.__flockrGlobalToast) return          // the global one handles it
            if (window.__flockrActiveConversationId === e.conversation_id) return
            let info = {}
            try { info = (await axios.get(`/api/messages/${e.message_id}/toast-info`)).data ?? {} } catch {}
            if (info.archived) return                                     // archived chats stay quiet
            if (window.__flockrActiveConversationId === e.conversation_id) return
            clearTimeout(timer.current)
            setToast({ ...e, ...info, body: info.body ?? e.body })
            chime()
            timer.current = setTimeout(() => setToast(null), 6000)
        }
        channel.listen('.NewMessageToast', handler)
        return () => { try { channel.stopListening('.NewMessageToast', handler) } catch {} }
    }, [userId, embedded])

    useEffect(() => () => clearTimeout(timer.current), [])
    if (!toast) return null
    const dismiss = () => { clearTimeout(timer.current); setToast(null) }
    return (
        <div style={{ position: 'fixed', top: 'calc(10px + env(safe-area-inset-top, 0px))', left: 0, right: 0, zIndex: 9999, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
            <MessageToast toast={toast} onDismiss={dismiss} onOpen={(t) => { dismiss(); router.visit(`/inbox?user=${t.sender?.id}`) }} />
        </div>
    )
}

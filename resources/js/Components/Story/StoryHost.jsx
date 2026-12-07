import { useEffect, useState } from 'react'
import StoryViewer from './StoryViewer'
import { refreshRings } from '@/lib/storyRings'
import { usePage } from '@inertiajs/react'

/** Mounted once in the layout: opens the story viewer when any ringed avatar is tapped. */
export default function StoryHost() {
    const { auth } = usePage().props
    const [user, setUser] = useState(null)
    useEffect(() => {
        const h = (e) => setUser(e.detail?.user || null)
        window.addEventListener('flockr:open-story', h)
        return () => window.removeEventListener('flockr:open-story', h)
    }, [])
    // Live story updates: a followed person posts/deletes a story → refresh rings + tray (no page refresh needed)
    const myId = auth?.user?.id
    useEffect(() => {
        const bump = () => { refreshRings(); window.dispatchEvent(new CustomEvent('flockr:stories-changed')) }
        let ch
        if (myId && window.Echo) { ch = window.Echo.private(`App.Models.User.${myId}`); ch.listen('.StoriesChanged', bump) }
        // safety net when the socket is asleep (phone locked, tab hidden): refresh on return
        const vis = () => { if (!document.hidden) bump() }
        document.addEventListener('visibilitychange', vis)
        return () => { document.removeEventListener('visibilitychange', vis); try { ch?.stopListening('.StoriesChanged', bump) } catch {} }
    }, [myId])
    if (!user) return null
    return <StoryViewer queue={[{ user, is_me: auth?.user?.id === user.id }]} onClose={() => { setUser(null); refreshRings() }} onChanged={refreshRings} />
}

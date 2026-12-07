import { useEffect, useState } from 'react'
import axios from 'axios'

/**
 * One shared, batched lookup of "does this person have a story?" so every avatar in the app can show a ring
 * without each one making its own request.
 */
const cache = new Map()          // id -> { v: status|null, t: timestamp }
const subs = new Map()           // id -> Set(fn)
let queue = new Set()
let timer = null
const TTL = 60_000

const notify = (id) => subs.get(id)?.forEach(f => f(cache.get(id)?.v ?? null))

function flush() {
    timer = null
    const ids = [...queue]; queue = new Set()
    if (!ids.length) return
    axios.get('/api/stories/rings', { params: { ids: ids.join(',') } })
        .then(r => { ids.forEach(id => { cache.set(id, { v: r.data?.[id] ?? null, t: Date.now() }); notify(id) }) })
        .catch(() => { ids.forEach(id => cache.set(id, { v: null, t: Date.now() })) })
}

function want(id) {
    const hit = cache.get(id)
    if (hit && Date.now() - hit.t < TTL) return
    queue.add(id)
    if (!timer) timer = setTimeout(flush, 60)
}

/** Call after viewing/posting a story so rings refresh straight away. */
export function refreshRings() { cache.clear(); subs.forEach((set, id) => { if (set.size) want(id) }) }

export function useStoryRing(userId, enabled = true) {
    const id = Number(userId) || 0
    const [st, setSt] = useState(() => (id ? cache.get(id)?.v ?? null : null))
    useEffect(() => {
        if (!id || !enabled) return
        let set = subs.get(id); if (!set) { set = new Set(); subs.set(id, set) }
        set.add(setSt); want(id)
        if (cache.has(id)) setSt(cache.get(id).v)
        return () => { set.delete(setSt) }
    }, [id, enabled])
    return enabled ? st : null
}

export function openStoryFor(user) { window.dispatchEvent(new CustomEvent('flockr:open-story', { detail: { user } })) }

// Outbox: sends chat messages from OUTSIDE React, so leaving the page (or the chat) never cancels or loses them.
// Components just subscribe to events. Failed sends (no / poor internet, timeouts, 5xx) retry on their own
// with back-off and again the moment the browser comes back online.

const items = new Map()      // id -> { id, scope, opt, run, status, tries, timer }
const subs = new Set()
const MAX_AUTO = 6

const emit = (ev) => subs.forEach((fn) => { try { fn(ev) } catch {} })
const netFail = (err) => {
    const s = err?.response?.status
    return !err?.response || err.code === 'ECONNABORTED' || s === 408 || s === 429 || (s >= 500 && s < 600)
}

async function attempt(it) {
    clearTimeout(it.timer)
    it.status = 'sending'
    emit({ type: 'sending', scope: it.scope, optId: it.id })
    try {
        const data = await it.run(it.opt)
        items.delete(it.id)
        emit({ type: 'done', scope: it.scope, optId: it.id, data, meta: it.meta })
    } catch (err) {
        if (netFail(err)) {
            it.status = 'failed'; it.tries += 1
            emit({ type: 'failed', scope: it.scope, optId: it.id })
            if (it.tries <= MAX_AUTO) it.timer = setTimeout(() => attempt(it), Math.min(30000, 3000 * 2 ** (it.tries - 1)))
        } else {
            items.delete(it.id)
            emit({ type: 'dropped', scope: it.scope, optId: it.id, status: err?.response?.status, data: err?.response?.data, message: err?.response?.data?.message })
        }
    }
}

if (typeof window !== 'undefined') {
    window.addEventListener('online', () => items.forEach((it) => { if (it.status === 'failed') { it.tries = 0; attempt(it) } }))
}

export const outbox = {
    /** scope e.g. `dm:12` / `room:5`; run(opt) must return the saved message (it may throw an axios error). */
    send(scope, opt, run, meta = null) {
        const it = { id: opt.id, scope, opt, run, status: 'sending', tries: 0, timer: null, meta }
        items.set(opt.id, it)
        attempt(it)
    },
    /** Tap "Retry" on a bubble. */
    retry(optId) { const it = items.get(optId); if (it && it.status !== 'sending') { it.tries = 0; attempt(it) } },
    /** Unsent bubbles for a chat – re-added when you come back to it. */
    pending(scope) {
        return [...items.values()].filter((i) => i.scope === scope)
            .map((i) => ({ ...i.opt, _failed: i.status === 'failed', _optimistic: i.status === 'sending' }))
    },
    has: (optId) => items.has(optId),
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn) },
}

export default outbox

import { useSyncExternalStore } from 'react'
import axios from 'axios'

// One shared source of truth for "do I follow this person?" so the chat start card,
// follower lists and profile buttons never disagree.
const state = new Map()
const subs = new Set()
const emit = () => subs.forEach(f => f())
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }

export const setFollow = (id, value) => { state.set(id, !!value); emit() }
export const useFollowing = (id, fallback = false) =>
  useSyncExternalStore(subscribe, () => (state.has(id) ? state.get(id) : !!fallback), () => !!fallback)

/** Optimistic toggle. Resolves with the final server value (or reverts on failure). */
export async function toggleFollow(id, current) {
  const next = !current
  setFollow(id, next)
  try {
    const { data } = await axios.post(`/api/users/${id}/follow`)
    if (typeof data?.following === 'boolean') setFollow(id, data.following)
    return data?.following ?? next
  } catch (e) {
    setFollow(id, current)
    throw e
  }
}

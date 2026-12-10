import { usePage } from '@inertiajs/react'

/** True when this user's birthday is today (and they let others see it). */
export function useIsBirthday(userId) {
    const ids = usePage().props.birthdayIds
    return !!userId && Array.isArray(ids) && ids.includes(Number(userId))
}

/** 🎂🎉 next to a name on the person's birthday. Renders nothing the rest of the year. */
export default function BirthdayMark({ userId, size = 14 }) {
    const on = useIsBirthday(userId)
    if (!on) return null
    return <span title="It's their birthday!" aria-label="Birthday today" style={{ fontSize: size, lineHeight: 1, marginLeft: 4, flexShrink: 0 }}>🎂🎉</span>
}

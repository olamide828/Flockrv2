import { RiVerifiedBadgeFill } from 'react-icons/ri'

export default function VerifiedBadge({ type, size = 16 }) {
    if (!type) return null
    const color = type === 'subscription' ? '#3B82F6' : '#FF6B35'
    return <RiVerifiedBadgeFill size={size} color={color} style={{ flexShrink: 0 }} />
}
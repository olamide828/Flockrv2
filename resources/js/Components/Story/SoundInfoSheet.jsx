import { useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { Link } from '@inertiajs/react'
import { RiBookmarkFill, RiBookmarkLine, RiCloseLine, RiMusic2Fill, RiVolumeUpLine, RiVolumeMuteLine } from 'react-icons/ri'

const row = (label, value) => value ? (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '10px 0', borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 14 }}>
        <span style={{ opacity: 0.55 }}>{label}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{value}</span>
    </div>
) : null
const fmt = (n) => { n = Math.round(Number(n) || 0); return n ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : null }

/** Metadata of the music on a story: cover, title, artist(s), details + a save icon. */
export default function SoundInfoSheet({ sound, onClose, muted, onToggleMute, onSaved }) {
    const [saved, setSaved] = useState(!!sound.is_saved)
    const [busy, setBusy] = useState(false)
    const [note, setNote] = useState('')
    const toggle = async () => {
        if (busy) return
        const was = saved
        setBusy(true); setNote(''); setSaved(!was)            // instant feedback, rolled back if the server says no
        try {
            const r = await axios.post(`/api/sounds/${sound.id}/save`)
            const v = !!r.data?.saved
            setSaved(v); onSaved?.(v); setNote(v ? 'Saved to your sounds' : 'Removed from saved')
        } catch (e) {
            setSaved(was)
            if (e?.response?.status === 401) { window.location.href = '/login'; return }
            setNote(e?.response?.status === 404 ? "This sound isn't available to save." : "Couldn't save. Check your connection and try again.")
        } finally { setBusy(false) }
    }
    const link = sound.path || null
    return createPortal(
        <>
            <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 4290, background: 'rgba(0,0,0,0.6)' }} />
            <div role="dialog" aria-label="About this sound" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 4300, background: '#141414', color: '#fff', borderRadius: '22px 22px 0 0', padding: '18px 18px calc(env(safe-area-inset-bottom) + 18px)' }}>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                    <div style={{ width: 84, height: 84, borderRadius: 16, overflow: 'hidden', flexShrink: 0, background: 'linear-gradient(135deg,#ff5c00,#7c3aed)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {sound.cover_url ? <img src={sound.cover_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <RiMusic2Fill size={34} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{sound.title}</div>
                        <div style={{ opacity: 0.65, fontSize: 14, marginTop: 4 }}>{sound.artist || 'Unknown artist'}</div>
                    </div>
                    <button onClick={toggle} disabled={busy} aria-label={saved ? 'Remove from saved' : 'Save sound'} style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', background: saved ? '#ff5c00' : 'rgba(255,255,255,0.12)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                        {saved ? <RiBookmarkFill size={22} /> : <RiBookmarkLine size={22} />}
                    </button>
                    <button onClick={onClose} aria-label="Close" style={{ width: 36, height: 36, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, alignSelf: 'flex-start' }}><RiCloseLine size={20} /></button>
                </div>
                {note && <div style={{ marginTop: 10, fontSize: 13, color: saved ? '#34d399' : '#f87171', textAlign: 'center' }}>{note}</div>}
                {onToggleMute && <button onClick={onToggleMute} style={{ marginTop: 12, width: '100%', height: 42, borderRadius: 999, border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.07)', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>{muted ? <RiVolumeMuteLine size={18} /> : <RiVolumeUpLine size={18} />}{muted ? 'Sound is off. Tap to turn on' : 'Sound is on. Tap to mute'}</button>}
                <div style={{ marginTop: 14 }}>
                    {row('Artist', sound.artist)}
                    {row('Genre', sound.genre)}
                    {row('Length', fmt(sound.duration))}
                    {row('Used in', sound.uses_count ? `${Number(sound.uses_count).toLocaleString()} video${sound.uses_count === 1 ? '' : 's'}` : null)}
                    {row('Credit', sound.attribution)}
                </div>
                {link && <Link href={link} style={{ display: 'block', textAlign: 'center', marginTop: 12, height: 46, lineHeight: '46px', borderRadius: 999, background: '#fff', color: '#000', fontWeight: 800, textDecoration: 'none' }}>See videos with this sound</Link>}
            </div>
        </>, document.body)
}

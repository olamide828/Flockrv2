import { RiCloseLine, RiImageFill, RiVideoFill, RiMicFill, RiShareForwardFill, RiHeartFill } from 'react-icons/ri'

const SHARED = { video: 'a video', post: 'a post', product: 'a product', profile: 'a profile', room: 'a room', sound: 'a sound', comment: 'a comment', story: 'a story' }

/** What the pop-up line says + its little icon (photo / video / voice / shared item), like the chat list preview. */
export function toastPreview(t) {
    const ic = { flexShrink: 0 }
    if (t.shared_type) return { icon: <RiShareForwardFill size={14} style={ic} />, text: t.shared_type === 'story_reply' ? `Replied to your story${t.body ? ': ' + t.body : ''}` : `Shared ${SHARED[t.shared_type] ?? 'something'}` }
    if (t.media_type === 'audio') {
        const d = Math.round(Number(t.audio_duration) || 0)
        return { icon: <RiMicFill size={14} style={ic} />, text: d ? `Voice message ${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}` : 'Voice message' }
    }
    if (t.media_type === 'video') return { icon: <RiVideoFill size={14} style={ic} />, text: t.body || 'Video' }
    if (t.media_type === 'image') return { icon: <RiImageFill size={14} style={ic} />, text: t.body || 'Photo' }
    return { icon: null, text: t.body || 'New message' }
}

/** WhatsApp-style banner: avatar, name, one-line preview. Tap to open the chat. No reply box. */
export default function MessageToast({ toast, onOpen, onDismiss }) {
    const s = toast.sender ?? {}
    const { icon, text } = toastPreview(toast)
    const avatar = s.avatar_url ?? s.avatar ?? `https://ui-avatars.com/api/?name=${encodeURIComponent(s.name ?? 'U')}&background=1a1a1a&color=fff`
    return (
        <div className="mt-toast" role="status" onClick={() => onOpen(toast)}>
            <img src={avatar} alt="" className="mt-av" />
            <div className="mt-body">
                <p className="mt-name">{s.name}</p>
                <p className="mt-msg">{icon}<span>{text}</span></p>
            </div>
            <button className="mt-x" onClick={(e) => { e.stopPropagation(); onDismiss() }} aria-label="Dismiss"><RiCloseLine size={14} /></button>
            <style>{`
                .mt-toast { position: relative; display: flex; align-items: center; gap: 12px; width: 360px; max-width: calc(100vw - 24px); padding: 10px 40px 10px 10px; background: rgba(22,22,24,0.88); backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%); border: 1px solid rgba(255,255,255,0.12); border-radius: 18px; box-shadow: 0 12px 32px rgba(0,0,0,0.45); cursor: pointer; pointer-events: auto; animation: mtIn .3s cubic-bezier(.16,1,.3,1); }
                .mt-av { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: #222; }
                .mt-body { flex: 1; min-width: 0; }
                .mt-name { margin: 0 0 2px; color: #fff; font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                .mt-msg { margin: 0; display: flex; align-items: center; gap: 5px; color: rgba(255,255,255,0.72); font-size: 13px; min-width: 0; }
                .mt-msg span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
                .mt-x { position: absolute; top: 8px; right: 8px; width: 22px; height: 22px; border-radius: 50%; background: rgba(255,255,255,0.1); border: none; color: rgba(255,255,255,0.6); display: flex; align-items: center; justify-content: center; cursor: pointer; }
                @keyframes mtIn { from { opacity: 0; transform: translateY(-16px) scale(.97) } to { opacity: 1; transform: none } }
            `}</style>
        </div>
    )
}

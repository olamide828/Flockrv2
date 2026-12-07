import { useEffect, useState } from 'react'
import MentionSuggest, { detectMention, applyMentions } from '@/Components/Common/MentionSuggest'
import { RiImage2Line, RiSendPlaneFill, RiMicFill, RiDeleteBinLine } from 'react-icons/ri'
import useVoiceRecorder from './useVoiceRecorder'
import { ACCENT, GLASS, glassCircle } from './glass'

/**
 * Floating glass composer: [image] [message box] [send]. No bar behind it: the three controls float over the chat.
 * ONE textarea for the Inbox and the Room chat (auto-grows up to 5 lines; 16px so iPhones don't zoom in).
 *
 * `top` renders above the row (reply chip, media preview, mention list…). `children` replaces the whole row
 * (used for "you blocked this user", "request limit reached", etc.).
 */
export default function GlassComposer({
    composerRef, value, onChange, onSubmit, onPickMedia, inputRef, mediaInputRef,
    placeholder = 'Message', sending = false, canSend, maxLength = 8000, top, children,
    onInputExtra, acceptMedia = 'image/*,video/*', onVoice, onVoiceError, onRecordingChange, mentions = true,
}) {
    const [mention, setMention] = useState(null)
    const ready = canSend ?? value.trim().length > 0
    const vr = useVoiceRecorder()
    const [sendingVoice, setSendingVoice] = useState(false)
    const mm = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
    const startVoice = async () => { const ok = await vr.start(); if (!ok) onVoiceError?.(vr.error || 'Could not start recording.') }
    const sendVoice = async () => {
        if (sendingVoice) return
        setSendingVoice(true)
        try { const out = await vr.stop(); if (out) await onVoice?.(out.file, out.duration, out.waveform) } finally { setSendingVoice(false) }
    }
    const showMic = !!onVoice && !ready
    useEffect(() => { onRecordingChange?.(vr.recording) }, [vr.recording])
    const checkMention = (el) => { if (mentions) setMention(detectMention(el.value, el.selectionStart)) }
    const pickMention = (us) => {
        if (!mention) return
        const next = applyMentions(value, mention, us.map(u => u.username))
        onChange(next); setMention(null)
        requestAnimationFrame(() => { const el = inputRef?.current; if (el) { el.focus(); el.setSelectionRange(next.length, next.length) } })
    }

    return (
        <div ref={composerRef} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20, padding: '8px 12px calc(env(safe-area-inset-bottom) + 10px)', display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none' }}>
            {top ? <div style={{ pointerEvents: 'auto' }}>{top}</div> : null}
            {mention && !vr.recording && <div style={{ pointerEvents: 'auto' }}><MentionSuggest query={mention.query} onPickMany={pickMention} onClose={() => setMention(null)} /></div>}

            {children ? (
                <div style={{ pointerEvents: 'auto' }}>{children}</div>
            ) : vr.recording ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'none' }}>
                    <button type="button" onClick={vr.cancel} aria-label="Cancel recording" style={{ ...glassCircle(44), pointerEvents: 'auto', color: '#f87171' }}><RiDeleteBinLine size={21} /></button>
                    <div style={{ ...GLASS, pointerEvents: 'auto', flex: 1, borderRadius: 22, minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', color: '#fff', fontSize: 15 }}>
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', flexShrink: 0, animation: 'voicePulse 1s ease-in-out infinite' }} />
                        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, flexShrink: 0 }}>{mm(vr.seconds)}</span>
                        <div style={{ flex: 1, minWidth: 0, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2, overflow: 'hidden' }}>
                            {(vr.levels.length ? vr.levels : Array(24).fill(8)).map((h, i) => (
                                <span key={i} style={{ width: 3, flexShrink: 0, height: `${Math.max(12, h)}%`, borderRadius: 2, background: i > (vr.levels.length || 24) - 3 ? '#ff7a3a' : 'rgba(255,255,255,0.75)', transition: 'height .08s linear' }} />
                            ))}
                        </div>
                    </div>
                    <button type="button" onClick={sendVoice} disabled={sendingVoice} aria-label="Send voice note" style={{ ...glassCircle(44, { background: ACCENT, border: '1px solid rgba(255,255,255,0.25)', color: '#fff', backdropFilter: 'none', WebkitBackdropFilter: 'none' }), pointerEvents: 'auto' }}><RiSendPlaneFill size={20} /></button>
                    <style>{`@keyframes voicePulse{0%,100%{opacity:1}50%{opacity:.25}}`}</style>
                </div>
            ) : (
                <form onSubmit={onSubmit} style={{ display: 'flex', alignItems: 'flex-end', gap: 8, pointerEvents: 'none' }}>
                    <button type="button" aria-label="Send a photo or video" onClick={() => mediaInputRef?.current?.click()} style={{ ...glassCircle(44), pointerEvents: 'auto' }}>
                        <RiImage2Line size={22} />
                    </button>
                    <input ref={mediaInputRef} type="file" accept={acceptMedia} style={{ display: 'none' }}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickMedia?.(f); e.target.value = '' }} />

                    <div style={{ ...GLASS, pointerEvents: 'auto', flex: 1, minWidth: 0, borderRadius: 22, padding: '0 16px', display: 'flex', alignItems: 'center', minHeight: 44 }}>
                        <textarea
                            ref={inputRef}
                            value={value}
                            rows={1}
                            maxLength={maxLength}
                            placeholder={placeholder}
                            onChange={(e) => { onChange(e.target.value); onInputExtra?.(e); checkMention(e.target) }}
                            onClick={(e) => checkMention(e.target)}
                            onKeyUp={(e) => { if (e.key.startsWith('Arrow')) checkMention(e.target) }}
                            onInput={(e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px' }}
                            style={{ flex: 1, width: '100%', background: 'none', border: 'none', outline: 'none', resize: 'none', color: '#fff', fontSize: 16, lineHeight: 1.35, padding: '11px 0', fontFamily: 'inherit', maxHeight: 120, overflowY: 'auto' }}
                        />
                    </div>

                    {showMic ? (
                        <button type="button" onClick={startVoice} aria-label="Record a voice note" style={{ ...glassCircle(44), pointerEvents: 'auto' }}>
                            <RiMicFill size={21} />
                        </button>
                    ) : (
                    <button type="submit" disabled={!ready || sending} aria-label="Send"
                            style={{ ...glassCircle(44, ready ? { background: ACCENT, border: '1px solid rgba(255,255,255,0.25)', color: '#fff', boxShadow: '0 6px 22px rgba(255,92,0,0.45), inset 0 1px 0 rgba(255,255,255,0.35)', backdropFilter: 'none', WebkitBackdropFilter: 'none' } : {}), pointerEvents: 'auto', cursor: ready ? 'pointer' : 'default', opacity: sending ? 0.7 : 1 }}>
                            <RiSendPlaneFill size={20} />
                        </button>
                    )}
                </form>
            )}
        </div>
    )
}

/** Glass capsule for status text in place of the composer ("You blocked this user", "request limit reached"…). */
export const GlassNotice = ({ children, tone }) => (
    <div style={{ ...GLASS, borderRadius: 20, padding: '12px 16px', textAlign: 'center', color: tone === 'bad' ? '#fca5a5' : 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 1.5 }}>{children}</div>
)

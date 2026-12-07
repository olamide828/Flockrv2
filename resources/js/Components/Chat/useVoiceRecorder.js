import { useCallback, useEffect, useRef, useState } from 'react'

const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
export const MAX_VOICE_SECONDS = 300

const pickMime = () => {
    try { return MIMES.find(m => window.MediaRecorder?.isTypeSupported?.(m)) || '' } catch { return '' }
}
const extFor = (mime) => (mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm')

/** Squash raw samples into at most 64 bars (0-100) for the stored waveform. */
export function bars(raw, n = 48) {
    if (!raw?.length) return []
    const out = [], size = raw.length / n
    for (let i = 0; i < Math.min(n, raw.length); i++) {
        const a = Math.floor(i * (raw.length / Math.min(n, raw.length))), b = Math.max(a + 1, Math.floor((i + 1) * (raw.length / Math.min(n, raw.length))))
        let m = 0; for (let j = a; j < b; j++) m = Math.max(m, raw[j] || 0)
        out.push(Math.max(6, m))
    }
    return out
}

/** Records a voice note with MediaRecorder. start() → stop() resolves { file, duration } (or null if cancelled / too short). */
export default function useVoiceRecorder() {
    const [recording, setRecording] = useState(false)
    const [seconds, setSeconds] = useState(0)
    const [error, setError] = useState('')
    const [levels, setLevels] = useState([])   // live bars while recording (0-100)
    const ctx = useRef(null), raf = useRef(null), peaks = useRef([])
    const rec = useRef(null), chunks = useRef([]), stream = useRef(null), t0 = useRef(0), tick = useRef(null), cancelled = useRef(false), resolver = useRef(null)

    const cleanup = () => {
        clearInterval(tick.current); clearInterval(raf.current)
        try { ctx.current?.close() } catch {}
        ctx.current = null
        try { stream.current?.getTracks().forEach(t => t.stop()) } catch {}
        stream.current = null; rec.current = null; setRecording(false)
    }
    useEffect(() => () => { try { rec.current?.state === 'recording' && rec.current.stop() } catch {}; cleanup() }, [])

    const start = useCallback(async () => {
        setError('')
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setError('Voice notes are not supported on this browser.'); return false }
        try {
            const s = await navigator.mediaDevices.getUserMedia({ audio: true })
            stream.current = s; chunks.current = []; cancelled.current = false
            const mime = pickMime()
            const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined)
            rec.current = r
            r.ondataavailable = (e) => { if (e.data?.size) chunks.current.push(e.data) }
            r.onstop = () => {
                const duration = Math.max(1, Math.round((Date.now() - t0.current) / 1000))
                const type = r.mimeType || mime || 'audio/webm'
                const blob = new Blob(chunks.current, { type })
                const ok = !cancelled.current && duration >= 1 && blob.size > 800
                const out = ok ? { file: new File([blob], `voice-${Date.now()}.${extFor(type)}`, { type }), duration, waveform: bars(peaks.current) } : null
                cleanup(); setSeconds(0); setLevels([])
                resolver.current?.(out); resolver.current = null
            }
            // live loudness sampling for the waveform
            peaks.current = []
            try {
                const AC = window.AudioContext || window.webkitAudioContext
                if (AC) {
                    const c = new AC(); ctx.current = c
                    const an = c.createAnalyser(); an.fftSize = 256
                    c.createMediaStreamSource(s).connect(an)
                    const buf = new Uint8Array(an.fftSize)
                    raf.current = setInterval(() => {
                        an.getByteTimeDomainData(buf)
                        let m = 0; for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128))
                        const v = Math.min(100, Math.round((m / 128) * 140))
                        peaks.current.push(v)
                        setLevels(l => [...l.slice(-39), v])
                    }, 80)
                }
            } catch {}
            t0.current = Date.now(); setSeconds(0); r.start(250); setRecording(true)
            tick.current = setInterval(() => {
                const sec = Math.floor((Date.now() - t0.current) / 1000)
                setSeconds(sec)
                if (sec >= MAX_VOICE_SECONDS) { try { r.state === 'recording' && r.stop() } catch {} }
            }, 250)
            return true
        } catch (e) {
            cleanup()
            setError(e?.name === 'NotAllowedError' ? 'Allow microphone access to record a voice note.' : 'Could not start the microphone.')
            return false
        }
    }, [])

    const stop = useCallback(() => new Promise(resolve => {
        const r = rec.current
        if (!r || r.state === 'inactive') { resolve(null); return }
        resolver.current = resolve; cancelled.current = false
        try { r.stop() } catch { resolve(null) }
    }), [])

    const cancel = useCallback(() => {
        cancelled.current = true
        const r = rec.current
        try { r && r.state !== 'inactive' ? r.stop() : cleanup() } catch { cleanup() }
        setSeconds(0)
    }, [])

    return { recording, seconds, error, levels, start, stop, cancel }
}

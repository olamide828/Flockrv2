import { useRef, useState } from 'react'
import { router } from '@inertiajs/react'
import axios from 'axios'
import { RiCameraLine } from 'react-icons/ri'

const grad = 'linear-gradient(90deg,#ff9a1f,#ff5c00)'
const shell = { position: "fixed", inset: 0, zIndex: 50, background: 'radial-gradient(circle at 20% 0%, rgba(255,140,40,0.18), transparent 55%), #0a0a0a', display: 'flex', justifyContent: 'center', overflowY: 'auto' }
const col = { width: '100%', maxWidth: 440, minHeight: '100dvh', display: 'flex', flexDirection: 'column', padding: 'calc(env(safe-area-inset-top) + 28px) 24px calc(env(safe-area-inset-bottom) + 24px)', boxSizing: 'border-box' }
const bigBtn = { width: '100%', padding: 15, borderRadius: 14, border: 'none', background: grad, color: '#fff', fontWeight: 800, fontSize: 15.5, cursor: 'pointer' }
const ghostBtn = { width: '100%', padding: 14, borderRadius: 14, border: '1px solid rgba(255,138,77,0.5)', background: 'none', color: '#ff8a4d', fontWeight: 700, fontSize: 15, cursor: 'pointer' }

function Avatar({ src, size = 170 }) {
    return (
        <div style={{ width: size, height: size, borderRadius: '50%', border: '3px solid #ff5c00', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', overflow: 'hidden', background: 'rgba(255,255,255,0.06)', margin: '0 auto' }}>
            {src ? <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                 : <svg viewBox="0 0 100 100" width={size * 0.78} height={size * 0.78}><circle cx="50" cy="34" r="17" fill="rgba(255,255,255,0.22)" /><ellipse cx="50" cy="92" rx="34" ry="30" fill="rgba(255,255,255,0.22)" /></svg>}
        </div>
    )
}

/** Right after sign-up: "You're all set!" add a picture (or skip) → welcome → on to onboarding. */
export default function WelcomeFlow({ user, next }) {
    const [step, setStep] = useState('photo')
    const [avatar, setAvatar] = useState(user?.avatar_url || null)
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const file = useRef(null)

    const upload = async (f) => {
        if (!f) return
        setBusy(true); setErr('')
        setAvatar(URL.createObjectURL(f))
        const fd = new FormData(); fd.append('avatar', f)
        try { const { data } = await axios.post('/api/welcome/avatar', fd); setAvatar(data.avatar_url || avatar); setStep('welcome') }
        catch (e) { setErr(e?.response?.data?.errors?.avatar?.[0] || 'Could not upload that picture. Try another one.'); setAvatar(user?.avatar_url || null) }
        setBusy(false)
    }
    const finish = () => router.visit(next || '/')

    return (
        <div style={shell}>
            <div style={col}>
                {step === 'photo' && (<>
                    <div style={{ flex: 1, textAlign: 'center', paddingTop: 36 }}>
                        <h2 style={{ color: '#fff', fontSize: 26, margin: '0 0 8px' }}>You're all set!</h2>
                        <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: 14.5, lineHeight: 1.55, margin: '0 auto 36px', maxWidth: 300 }}>Add a profile picture so people recognise you.</p>
                        <Avatar src={avatar} />
                        {err && <p style={{ color: '#fca5a5', fontSize: 13, margin: '16px 0 0' }}>{err}</p>}
                    </div>
                    <input ref={file} type="file" accept="image/*" hidden onChange={e => upload(e.target.files?.[0])} />
                    <button type="button" disabled={busy} onClick={() => file.current?.click()} style={{ ...bigBtn, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: busy ? 0.7 : 1 }}><RiCameraLine size={18} />{busy ? 'Uploading…' : 'Add picture'}</button>
                    <button type="button" disabled={busy} onClick={() => setStep('welcome')} style={{ ...ghostBtn, marginTop: 10 }}>Skip</button>
                </>)}

                {step === 'welcome' && (<>
                    <div style={{ flex: 1, textAlign: 'center', paddingTop: 70 }}>
                        <Avatar src={avatar} size={150} />
                        <h2 style={{ color: '#fff', fontSize: 25, margin: '28px 0 8px' }}>Welcome to Flockr, {user?.username}</h2>
                        <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: 14.5, margin: 0 }}>Let's start customizing your experience</p>
                    </div>
                    <button type="button" onClick={finish} style={bigBtn}>Continue</button>
                </>)}
            </div>
        </div>
    )
}

import { Link, router } from '@inertiajs/react'
import { useState } from 'react'
import { RiArrowLeftLine } from 'react-icons/ri'

const ORANGE = 'var(--flockr-orange, #FF6B35)'
const LINE = 'rgba(255,255,255,0.14)'

/** Text-only wordmark (no logo image), used on every auth page. */
export function AuthLogo({ size = 34, center = false }) {
    return (
        <Link href="/" className={`inline-flex items-center ${center ? 'justify-center' : ''}`} aria-label="Flockr home" style={{ textDecoration: 'none' }}>
            <span className="font-display font-extrabold text-white" style={{ fontSize: size, lineHeight: 1, letterSpacing: '-0.03em' }}>
                flockr<span style={{ color: ORANGE }}>.</span>
            </span>
        </Link>
    )
}

/** Round arrow-only back button (no "Back" word). Only render it when there is somewhere to go back to. */
export function BackButton({ onClick, href }) {
    const style = { width: 40, height: 40, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff', background: 'rgba(255,255,255,0.08)', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 0 }
    const icon = <RiArrowLeftLine size={20} style={{ display: 'block' }} />
    if (href) return <Link href={href} aria-label="Back" style={style}>{icon}</Link>
    return <button type="button" aria-label="Back" onClick={onClick ?? (() => (window.history.length > 1 ? window.history.back() : router.visit('/')))} style={style}>{icon}</button>
}

/**
 * Auth page: black canvas with soft orange glows, wordmark top-left, big left-aligned heading,
 * pill inputs and a gradient pill button. Back arrow (icon only) shows only when `back` is given.
 */
export default function AuthShell({ title, subtitle, children, footer, back, wordmark = true }) {
    return (
        <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 20px', position: 'relative', overflow: 'hidden', background: '#070708' }}>
            <div aria-hidden style={{ position: 'absolute', top: -160, left: -120, width: 420, height: 420, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,92,0,0.30), transparent 65%)', pointerEvents: 'none' }} />
            <div aria-hidden style={{ position: 'absolute', bottom: -180, right: -140, width: 460, height: 460, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,179,0,0.14), transparent 65%)', pointerEvents: 'none' }} />
            <div style={{ width: '100%', maxWidth: 400, flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 1, paddingTop: 'max(18px, env(safe-area-inset-top))', paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44 }}>
                    {back}
                    {wordmark && <AuthLogo size={back ? 24 : 28} />}
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '24px 0' }}>
                    <h1 className="font-display" style={{ margin: 0, fontSize: 30, fontWeight: 800, color: '#fff', lineHeight: 1.15, letterSpacing: '-0.02em' }}>{title}</h1>
                    {subtitle && <p style={{ margin: '10px 0 22px', fontSize: 15, color: 'rgba(255,255,255,0.55)', lineHeight: 1.5 }}>{subtitle}</p>}
                    {!subtitle && <div style={{ height: 22 }} />}
                    {children}
                </div>
                {footer && <div style={{ textAlign: 'center', padding: '8px 0', fontSize: 14, color: 'rgba(255,255,255,0.65)' }}>{footer}</div>}
            </div>
        </div>
    )
}

/** Pill input with its label above (like the sign-in reference). `right` sits inside on the right (eye icon, status). */
export function IgInput({ label, error, right, value, onChange, type = 'text', ...rest }) {
    const [focus, setFocus] = useState(false)
    return (
        <div style={{ marginBottom: 14 }}>
            {label && <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.8)', margin: '0 0 7px 4px' }}>{label}</label>}
            <div style={{ position: 'relative' }}>
                <input type={type} value={value} onChange={onChange} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
                    style={{ width: '100%', height: 52, borderRadius: 999, background: 'rgba(255,255,255,0.07)', border: `1px solid ${error ? '#ef4444' : focus ? 'rgba(255,107,53,0.8)' : 'rgba(255,255,255,0.12)'}`, boxShadow: focus && !error ? '0 0 0 4px rgba(255,107,53,0.12)' : 'none', outline: 'none', color: '#fff', fontSize: 16, padding: `0 ${right ? 48 : 20}px 0 20px`, boxSizing: 'border-box', transition: 'border-color .15s, box-shadow .15s' }} {...rest} />
                {right && <div style={{ position: 'absolute', right: 10, top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}>{right}</div>}
            </div>
            {error && <p style={{ margin: '6px 0 0 6px', fontSize: 12, color: '#f87171' }}>{error}</p>}
        </div>
    )
}

export function PrimaryButton({ children, disabled, ...rest }) {
    return (
        <button {...rest} disabled={disabled}
            style={{ width: '100%', height: 52, marginTop: 8, borderRadius: 999, border: 'none', background: 'linear-gradient(135deg, #ff8a3d, #ff5c00)', boxShadow: '0 8px 24px rgba(255,92,0,0.32)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1, transition: 'opacity .15s' }}>
            {children}
        </button>
    )
}

export function OrDivider() {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '18px 0' }}>
            <div style={{ flex: 1, height: 1, background: LINE }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.45)', letterSpacing: '0.06em' }}>OR</span>
            <div style={{ flex: 1, height: 1, background: LINE }} />
        </div>
    )
}

/** Legacy field wrapper (forgot / reset password pages) */
export function Field({ label, error, hint, children }) {
    return (
        <div style={{ marginBottom: 12 }}>
            {label && <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.55)', marginBottom: 6 }}>{label}</label>}
            {children}
            {hint && !error && <p style={{ margin: '5px 2px 0', fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>{hint}</p>}
            {error && <p style={{ margin: '5px 2px 0', fontSize: 12, color: '#f87171' }}>{error}</p>}
        </div>
    )
}

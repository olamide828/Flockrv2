import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { RiCloseLine, RiLockFill, RiCheckLine, RiVipCrownFill, RiImageAddLine, RiDeleteBinLine, RiProhibitedLine } from 'react-icons/ri'
import { BUBBLE_STYLES, bubbleBox, ensureBubbleCss } from '@/lib/bubbleStyles'
import { LIVE_WALLPAPERS, LEGACY_THEME } from '@/lib/chatWallpapers'

// Kept for any file that still imports it from the old picker.
export const CHAT_THEMES = [
  { key: 'off', label: 'Off', free: true },
  ...LIVE_WALLPAPERS.map(w => ({ key: w.id, label: w.label, free: !w.pro })),
]

/**
 * Chat customisation sheet (chat header → more → Animation).
 *  - Everyone: 5 free bubble styles + free backgrounds.
 *  - Sellers: 10 more bubble styles, 10 live wallpapers and custom wallpapers.
 *    Not Pro yet? They're shown LOCKED; tapping one opens a small "View plans" sheet.
 */
export default function ThemePickerModal({
  conversationId, currentTheme = 'off', currentWallpaperId = null, currentBubble = 'classic',
  canUsePro, userRole, onSelectTheme, onSelectWallpaper, onSelectBubble, onUpgrade, onBecomeSeller, onClose,
}) {
  const isSeller = userRole === 'seller'
  const [tab, setTab] = useState('bubbles')
  const [theme, setTheme] = useState(LEGACY_THEME[currentTheme] || currentTheme)
  const [bubble, setBubble] = useState(currentBubble || 'classic')
  const [wpId, setWpId] = useState(currentWallpaperId)
  const [wallpapers, setWallpapers] = useState([])
  const [lockedFor, setLockedFor] = useState(null) // label of the perk that was tapped
  const [msg, setMsg] = useState(null)
  const fileRef = useRef(null)

  useEffect(() => { ensureBubbleCss() }, [])
  useEffect(() => {
    if (!canUsePro) return
    axios.get('/api/chat-wallpapers').then(r => setWallpapers(r.data || [])).catch(() => {})
  }, [canUsePro])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t) }, [msg])

  const fail = (e, fallback) => setMsg(e?.response?.data?.message || fallback)

  const pickBubble = async (s) => {
    if (s.pro && !canUsePro) return setLockedFor(`${s.label} bubble`)
    const prev = bubble
    setBubble(s.id); onSelectBubble?.(s.id)
    try { await axios.patch(`/api/conversations/${conversationId}/bubble-style`, { style: s.id }) }
    catch (e) { setBubble(prev); onSelectBubble?.(prev); fail(e, 'Could not change bubble style.') }
  }

  const pickTheme = async (id, w) => {
    if (w?.pro && !canUsePro) return setLockedFor(`${w.label} wallpaper`)
    const prev = theme, prevWp = wpId
    setTheme(id); setWpId(null); onSelectTheme?.(id)
    try { await axios.patch(`/api/conversations/${conversationId}/theme`, { theme: id }) }
    catch (e) { setTheme(prev); setWpId(prevWp); onSelectTheme?.(prev); fail(e, 'Could not change background.') }
  }

  const pickWallpaper = async (w) => {
    if (!canUsePro) return setLockedFor('Custom wallpapers')
    setWpId(w.id); setTheme('off'); onSelectWallpaper?.(w.id, w.url)
    try { await axios.patch(`/api/conversations/${conversationId}/wallpaper`, { wallpaper_id: w.id }) }
    catch (e) { fail(e, 'Could not set wallpaper.') }
  }

  // Shrinks big phone photos before upload (wallpapers never need more than ~1600px) so it finishes fast.
  const shrink = (file) => new Promise((resolve) => {
    if (file.size < 350 * 1024) return resolve(file)
    const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height))
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      c.toBlob(b => resolve(b ? new File([b], 'wallpaper.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.84)
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file) }
    img.src = url
  })

  // Instant: the wallpaper shows the moment it's picked; the upload finishes quietly in the background.
  const upload = async (file) => {
    if (!file) return
    if (!canUsePro) return setLockedFor('Custom wallpapers')
    const tempId = `tmp-${Date.now()}`
    const localUrl = URL.createObjectURL(file)
    const prev = { wp: wpId, theme, url: wallpapers.find(w => w.id === wpId)?.url ?? null }
    setWallpapers(l => [{ id: tempId, url: localUrl, pending: true }, ...l])
    setWpId(tempId); setTheme('off'); onSelectWallpaper?.(tempId, localUrl)
    try {
      const fd = new FormData(); fd.append('image', await shrink(file))
      const { data } = await axios.post('/api/chat-wallpapers', fd)
      axios.patch(`/api/conversations/${conversationId}/wallpaper`, { wallpaper_id: data.id }).catch(() => {})
      setWallpapers(l => l.map(w => w.id === tempId ? { ...data, url: localUrl } : w))   // keep the local image so nothing flickers
      setWpId(data.id); onSelectWallpaper?.(data.id, localUrl)
      const pre = new Image(); pre.onload = () => { setWallpapers(l => l.map(w => w.id === data.id ? { ...w, url: data.url } : w)); onSelectWallpaper?.(data.id, data.url) }; pre.src = data.url
    } catch (e) {
      setWallpapers(l => l.filter(w => w.id !== tempId))
      setWpId(prev.wp); setTheme(prev.theme); onSelectWallpaper?.(prev.wp, prev.url)
      fail(e, 'Upload failed. Use a JPG, PNG or WebP under 8MB.')
    }
  }

  const removeWp = async (w) => {
    try {
      await axios.delete(`/api/chat-wallpapers/${w.id}`)
      setWallpapers(l => l.filter(x => x.id !== w.id))
      if (wpId === w.id) { setWpId(null); onSelectWallpaper?.(null, null) }
    } catch (e) { fail(e, 'Could not delete.') }
  }

  const freeBubbles = BUBBLE_STYLES.filter(s => !s.pro)
  const proBubbles = BUBBLE_STYLES.filter(s => s.pro)
  const freeWalls = LIVE_WALLPAPERS.filter(w => !w.pro)
  const proWalls = LIVE_WALLPAPERS.filter(w => w.pro)

  const Lock = () => (
    <span style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: '50%', background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(255,255,255,0.2)' }}>
      <RiLockFill size={11} color="#fff" />
    </span>
  )
  const Tick = () => (
    <span style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: '50%', background: '#FF5C00', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <RiCheckLine size={13} color="#fff" />
    </span>
  )
  const Heading = ({ children, pro }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '16px 0 10px', color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase' }}>
      {pro && <RiVipCrownFill size={13} color="#FBBF24" />}{children}
    </div>
  )

  const BubbleTile = ({ s }) => {
    const locked = s.pro && !canUsePro
    const on = !locked && bubble === s.id
    return (
      <button type="button" onClick={() => pickBubble(s)} style={{ position: 'relative', padding: '16px 10px 10px', borderRadius: 16, cursor: 'pointer', textAlign: 'center', background: 'rgba(255,255,255,0.04)', border: on ? '2px solid #FF5C00' : '1px solid rgba(255,255,255,0.1)', opacity: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <div className="bb-anim" style={{ padding: '7px 12px', fontSize: 12, fontWeight: 600, ...bubbleBox(s.id, true) }}>Hey 👋</div>
        </div>
        <div style={{ marginTop: 10, color: '#fff', fontSize: 12, fontWeight: 600 }}>{s.label}</div>
        {locked ? <Lock /> : on ? <Tick /> : null}
      </button>
    )
  }

  const WallTile = ({ w }) => {
    const locked = w.pro && !canUsePro
    const on = !locked && !wpId && theme === w.id
    return (
      <button type="button" onClick={() => pickTheme(w.id, w)} style={{ position: 'relative', height: 92, borderRadius: 16, cursor: 'pointer', overflow: 'hidden', background: w.swatch, border: on ? '2px solid #FF5C00' : '1px solid rgba(255,255,255,0.12)', display: 'flex', alignItems: 'flex-end', padding: 8 }}>
        <span style={{ color: '#fff', fontSize: 12, fontWeight: 700, textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}>{w.label}</span>
        {locked ? <Lock /> : on ? <Tick /> : null}
      </button>
    )
  }

  const grid = (cols) => ({ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 10 })

  return createPortal(
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.6)' }} />
      <div role="dialog" aria-label="Customize chat" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1001, maxHeight: '86vh', display: 'flex', flexDirection: 'column', background: '#141414', borderTopLeftRadius: 24, borderTopRightRadius: 24, border: '1px solid rgba(255,255,255,0.08)', maxWidth: 560, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px 8px' }}>
          <div style={{ color: '#fff', fontSize: 17, fontWeight: 800 }}>Customize chat</div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: '50%', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><RiCloseLine size={18} color="#fff" /></button>
        </div>

        <div style={{ display: 'flex', gap: 6, padding: '4px 18px 0' }}>
          {[['bubbles', 'Chat bubbles'], ['backgrounds', 'Backgrounds']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTab(k)} style={{ flex: 1, padding: '9px 0', borderRadius: 12, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13, background: tab === k ? '#FF5C00' : 'rgba(255,255,255,0.07)', color: '#fff' }}>{label}</button>
          ))}
        </div>

        <div style={{ overflowY: 'auto', padding: '0 18px 28px', WebkitOverflowScrolling: 'touch' }}>
          {tab === 'bubbles' && (
            <>
              <Heading>Free for everyone</Heading>
              <div style={grid(3)}>{freeBubbles.map(s => <BubbleTile key={s.id} s={s} />)}</div>
              {isSeller && (
                <>
                  <Heading pro>Pro seller styles</Heading>
                  <div style={grid(3)}>{proBubbles.map(s => <BubbleTile key={s.id} s={s} />)}</div>
                </>
              )}
              {!isSeller && onBecomeSeller && (
                <button type="button" onClick={onBecomeSeller} style={{ marginTop: 18, width: '100%', padding: 12, borderRadius: 14, border: '1px dashed rgba(255,255,255,0.18)', background: 'transparent', color: 'rgba(255,255,255,0.65)', fontSize: 12.5, cursor: 'pointer' }}>
                  Sellers can unlock 30 more animated styles. Start selling
                </button>
              )}
            </>
          )}

          {tab === 'backgrounds' && (
            <>
              {isSeller && <div style={{ marginTop: 12, color: 'rgba(255,255,255,0.4)', fontSize: 12.5 }}>A Pro seller's background shows to anyone they chat with here.</div>}
              <Heading>Free for everyone</Heading>
              <div style={grid(3)}>
                <button type="button" onClick={() => pickTheme('off')} style={{ position: 'relative', height: 92, borderRadius: 16, cursor: 'pointer', background: '#0d0d0d', border: !wpId && theme === 'off' ? '2px solid #FF5C00' : '1px solid rgba(255,255,255,0.12)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#fff', fontSize: 12, fontWeight: 700 }}>
                  <RiProhibitedLine size={20} color="rgba(255,255,255,0.6)" />None
                  {!wpId && theme === 'off' && <Tick />}
                </button>
                {freeWalls.map(w => <WallTile key={w.id} w={w} />)}
              </div>

              {isSeller && (
                <>
                  <Heading pro>Live wallpapers · Pro</Heading>
                  <div style={grid(3)}>{proWalls.map(w => <WallTile key={w.id} w={w} />)}</div>

                  <Heading pro>Your own wallpapers · Pro</Heading>
                  <div style={grid(3)}>
                    <button type="button" onClick={() => canUsePro ? fileRef.current?.click() : setLockedFor('Custom wallpapers')} style={{ position: 'relative', height: 92, borderRadius: 16, cursor: 'pointer', background: 'rgba(255,255,255,0.04)', border: '1px dashed rgba(255,255,255,0.25)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                      <RiImageAddLine size={20} />Upload
                      {!canUsePro && <Lock />}
                    </button>
                    {wallpapers.map(w => (
                      <div key={w.id} style={{ position: 'relative', height: 92 }}>
                        <button type="button" onClick={() => !w.pending && pickWallpaper(w)} style={{ opacity: w.pending ? 0.6 : 1, width: '100%', height: '100%', padding: 0, borderRadius: 16, cursor: 'pointer', overflow: 'hidden', border: wpId === w.id ? '2px solid #FF5C00' : '1px solid rgba(255,255,255,0.12)', backgroundImage: `url(${w.url})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
                        {wpId === w.id && <Tick />}
                        {!w.pending && <button type="button" onClick={() => removeWp(w)} aria-label="Delete wallpaper" style={{ position: 'absolute', bottom: 6, right: 6, width: 24, height: 24, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><RiDeleteBinLine size={13} color="#fff" /></button>}
                      </div>
                    ))}
                  </div>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} />
                </>
              )}
              {!isSeller && onBecomeSeller && (
                <button type="button" onClick={onBecomeSeller} style={{ marginTop: 18, width: '100%', padding: 12, borderRadius: 14, border: '1px dashed rgba(255,255,255,0.18)', background: 'transparent', color: 'rgba(255,255,255,0.65)', fontSize: 12.5, cursor: 'pointer' }}>
                  30 more live wallpapers are a seller perk. Start selling
                </button>
              )}
            </>
          )}
        </div>

        {msg && <div style={{ position: 'absolute', left: 18, right: 18, bottom: 16, padding: '10px 14px', borderRadius: 12, background: '#2a1212', border: '1px solid rgba(239,68,68,0.5)', color: '#fca5a5', fontSize: 13 }}>{msg}</div>}
      </div>

      {lockedFor && (
        <>
          <div onClick={() => setLockedFor(null)} style={{ position: 'fixed', inset: 0, zIndex: 1010, background: 'rgba(0,0,0,0.55)' }} />
          <div role="dialog" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1011, maxWidth: 560, margin: '0 auto', background: '#1b1b1b', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: '22px 22px 26px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', margin: '0 auto 12px', background: 'linear-gradient(135deg,#FBBF24,#F59E0B)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RiVipCrownFill size={26} color="#1a1306" /></div>
            <div style={{ color: '#fff', fontSize: 17, fontWeight: 800 }}>{lockedFor} is a Pro perk</div>
            <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13.5, margin: '8px 0 18px', lineHeight: 1.5 }}>Upgrade to Flockr Pro to unlock all live wallpapers, animated bubble styles and custom chat wallpapers.</div>
            <button type="button" onClick={() => { setLockedFor(null); onUpgrade?.() }} style={{ width: '100%', padding: 13, borderRadius: 14, border: 'none', background: '#FF5C00', color: '#fff', fontWeight: 800, fontSize: 14.5, cursor: 'pointer' }}>View plans</button>
            <button type="button" onClick={() => setLockedFor(null)} style={{ marginTop: 8, width: '100%', padding: 11, background: 'none', border: 'none', color: 'rgba(255,255,255,0.55)', fontWeight: 600, fontSize: 13.5, cursor: 'pointer' }}>Not now</button>
          </div>
        </>
      )}
    </>,
    document.body
  )
}

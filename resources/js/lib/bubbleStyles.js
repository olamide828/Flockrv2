// Chat bubble styles. The first 15 are free for everyone; the 30 after them are Pro seller perks.
// Keep the ids in sync with ConversationController::BUBBLE_FREE / BUBBLE_PRO.

const ORANGE = 'linear-gradient(135deg,#FF7A45,#FF5C00)'

export const BUBBLE_STYLES = [
  // ── Free (5) ──────────────────────────────────────────────
  { id: 'classic', label: 'Classic',  pro: false, bg: ORANGE,                                             glow: '255,92,0' },
  { id: 'ocean',   label: 'Ocean',    pro: false, bg: 'linear-gradient(135deg,#38BDF8,#2563EB)',          glow: '56,189,248' },
  { id: 'mint',    label: 'Mint',     pro: false, bg: 'linear-gradient(135deg,#34D399,#059669)',          glow: '52,211,153', anim: 'pulse' },
  { id: 'grape',   label: 'Grape',    pro: false, bg: 'linear-gradient(135deg,#A78BFA,#7C3AED)',          glow: '167,139,250', anim: 'shine' },
  { id: 'rose',    label: 'Rose',     pro: false, bg: 'linear-gradient(135deg,#FB7185,#E11D48)',          glow: '251,113,133', anim: 'pulse' },
  // ── More free styles (10) ─────────────────────────────────
  { id: 'sunset',   label: 'Sunset',   pro: false, bg: 'linear-gradient(120deg,#FF512F,#F09819,#DD2476,#FF512F)',   glow: '255,120,60',  anim: 'shift' },
  { id: 'aurora',   label: 'Aurora',   pro: false, bg: 'linear-gradient(120deg,#00C9A7,#3B82F6,#8B5CF6,#00C9A7)',   glow: '80,180,255',  anim: 'shift' },
  { id: 'neon',     label: 'Neon',     pro: false, bg: 'linear-gradient(135deg,#06141F,#0B2A3A)', border: '1.5px solid #22D3EE', glow: '34,211,238', anim: 'glow' },
  { id: 'gold',     label: 'Gold',     pro: false, bg: 'linear-gradient(135deg,#F7D774,#C9962B)', dark: true,    glow: '247,215,116', anim: 'shine' },
  { id: 'lava',     label: 'Lava',     pro: false, bg: 'linear-gradient(120deg,#7F1D1D,#EF4444,#F97316,#7F1D1D)',  glow: '239,68,68',   anim: 'shift' },
  { id: 'candy',    label: 'Candy',    pro: false, bg: 'linear-gradient(120deg,#F472B6,#60A5FA,#C084FC,#F472B6)',   glow: '244,114,182', anim: 'shift' },
  { id: 'holo',     label: 'Holo',     pro: false, bg: 'linear-gradient(120deg,#FF9A9E,#FAD0C4,#A1C4FD,#C2FFD8,#FF9A9E)', dark: true, glow: '161,196,253', anim: 'shift' },
  { id: 'midnight', label: 'Midnight', pro: false, bg: 'linear-gradient(135deg,#1E1B4B,#312E81)', border: '1px solid rgba(165,180,252,0.6)', glow: '129,140,248', anim: 'glow' },
  { id: 'emerald',  label: 'Emerald',  pro: false, bg: 'linear-gradient(135deg,#064E3B,#10B981)', glow: '16,185,129',  anim: 'shine' },
  { id: 'frost',    label: 'Frost',    pro: false, bg: 'linear-gradient(135deg,rgba(186,230,253,0.55),rgba(125,211,252,0.35))', border: '1px solid rgba(224,242,254,0.7)', glow: '186,230,253', anim: 'shine' },
  // ── Pro sellers (30 more) ─────────────────────────────────
  { id: 'peach', label: 'Peach', pro: true, bg: 'linear-gradient(120deg,#FFB88C,#DE6262,#FFB88C)', glow: '222,98,98', anim: 'shift' },
  { id: 'cosmic', label: 'Cosmic', pro: true, bg: 'linear-gradient(135deg,#0F0C29,#302B63,#24243E)', border: '1px solid rgba(167,139,250,0.6)', glow: '167,139,250', anim: 'glow' },
  { id: 'bubblegum', label: 'Bubblegum', pro: true, bg: 'linear-gradient(120deg,#FF9A9E,#FECFEF,#FF9A9E)', dark: true, glow: '255,154,158', anim: 'shift' },
  { id: 'tropical', label: 'Tropical', pro: true, bg: 'linear-gradient(120deg,#00B09B,#96C93D,#00B09B)', glow: '0,176,155', anim: 'shift' },
  { id: 'cherry', label: 'Cherry', pro: true, bg: 'linear-gradient(135deg,#EB3349,#F45C43)', glow: '235,51,73', anim: 'pulse' },
  { id: 'sky', label: 'Sky', pro: true, bg: 'linear-gradient(135deg,#56CCF2,#2F80ED)', glow: '86,204,242', anim: 'shine' },
  { id: 'lilac', label: 'Lilac', pro: true, bg: 'linear-gradient(135deg,#C471F5,#FA71CD)', glow: '196,113,245', anim: 'shine' },
  { id: 'lime', label: 'Lime', pro: true, bg: 'linear-gradient(135deg,#A8E063,#56AB2F)', dark: true, glow: '168,224,99', anim: 'shine' },
  { id: 'coral', label: 'Coral', pro: true, bg: 'linear-gradient(135deg,#FF5E62,#FF9966)', glow: '255,94,98', anim: 'pulse' },
  { id: 'steel', label: 'Steel', pro: true, bg: 'linear-gradient(135deg,#485563,#29323C)', border: '1px solid rgba(148,163,184,0.35)', glow: '148,163,184', anim: 'shine' },
  { id: 'royal', label: 'Royal', pro: true, bg: 'linear-gradient(135deg,#141E30,#243B55)', border: '1.5px solid #60A5FA', glow: '96,165,250', anim: 'glow' },
  { id: 'plasma', label: 'Plasma', pro: true, bg: 'linear-gradient(120deg,#F953C6,#B91D73,#6A11CB,#F953C6)', glow: '249,83,198', anim: 'shift' },
  { id: 'mango', label: 'Mango', pro: true, bg: 'linear-gradient(120deg,#FFE259,#FFA751,#FFE259)', dark: true, glow: '255,167,81', anim: 'shift' },
  { id: 'galaxy', label: 'Galaxy', pro: true, bg: 'linear-gradient(120deg,#1F1C2C,#928DAB,#1F1C2C)', glow: '146,141,171', anim: 'shift' },
  { id: 'toxic', label: 'Toxic', pro: true, bg: 'linear-gradient(135deg,#0B1F0B,#14532D)', border: '1.5px solid #4ADE80', glow: '74,222,128', anim: 'glow' },
  { id: 'ruby', label: 'Ruby', pro: true, bg: 'linear-gradient(135deg,#9D050F,#E52D27)', glow: '229,45,39', anim: 'shine' },
  { id: 'pearl', label: 'Pearl', pro: true, bg: 'linear-gradient(135deg,#F5F7FA,#C3CFE2)', dark: true, glow: '195,207,226', anim: 'shine' },
  { id: 'matcha', label: 'Matcha', pro: true, bg: 'linear-gradient(135deg,#B5C99A,#7D9D5F)', dark: true, glow: '125,157,95', anim: 'pulse' },
  { id: 'sapphire', label: 'Sapphire', pro: true, bg: 'linear-gradient(135deg,#0F2027,#2C5364)', border: '1.5px solid #38BDF8', glow: '56,189,248', anim: 'glow' },
  { id: 'flame', label: 'Flame', pro: true, bg: 'linear-gradient(120deg,#F12711,#F5AF19,#F12711)', glow: '241,39,17', anim: 'shift' },
  { id: 'mermaid', label: 'Mermaid', pro: true, bg: 'linear-gradient(120deg,#43CEA2,#185A9D,#43CEA2)', glow: '67,206,162', anim: 'shift' },
  { id: 'twilight', label: 'Twilight', pro: true, bg: 'linear-gradient(120deg,#2C3E50,#FD746C,#2C3E50)', glow: '253,116,108', anim: 'shift' },
  { id: 'rosegold', label: 'Rose gold', pro: true, bg: 'linear-gradient(135deg,#ECC5C0,#C48B9F)', dark: true, glow: '196,139,159', anim: 'shine' },
  { id: 'obsidian', label: 'Obsidian', pro: true, bg: 'linear-gradient(135deg,#0A0A0A,#1F1F1F)', border: '1.5px solid #FF6B35', glow: '255,107,53', anim: 'glow' },
  { id: 'neonpink', label: 'Neon pink', pro: true, bg: 'linear-gradient(135deg,#1A0010,#2D0020)', border: '1.5px solid #FF2E93', glow: '255,46,147', anim: 'glow' },
  { id: 'electric', label: 'Electric', pro: true, bg: 'linear-gradient(135deg,#0B0A23,#1E1B4B)', border: '1.5px solid #8B5CF6', glow: '139,92,246', anim: 'glow' },
  { id: 'sunrise', label: 'Sunrise', pro: true, bg: 'linear-gradient(120deg,#FF9966,#FF5E62,#FFD200,#FF9966)', glow: '255,153,102', anim: 'shift' },
  { id: 'deepsea', label: 'Deep sea', pro: true, bg: 'linear-gradient(120deg,#2193B0,#6DD5ED,#2193B0)', glow: '33,147,176', anim: 'shift' },
  { id: 'velvet', label: 'Velvet', pro: true, bg: 'linear-gradient(135deg,#4B0082,#800080)', glow: '168,85,247', anim: 'shine' },
  { id: 'diamond', label: 'Diamond', pro: true, bg: 'linear-gradient(135deg,#E0EAFC,#CFDEF3)', border: '1px solid rgba(255,255,255,0.9)', dark: true, glow: '207,222,243', anim: 'shine' },
]

export const FREE_BUBBLE_IDS = BUBBLE_STYLES.filter(s => !s.pro).map(s => s.id)
export const PRO_BUBBLE_IDS = BUBBLE_STYLES.filter(s => s.pro).map(s => s.id)

const BY_ID = Object.fromEntries(BUBBLE_STYLES.map(s => [s.id, s]))
export const getBubble = (id) => BY_ID[id] || BY_ID.classic

// Pro styles only render when the sender can still use Pro.
export const resolveBubbleId = (id, senderIsPro) => {
  const s = BY_ID[id]
  if (!s) return 'classic'
  return s.pro && !senderIsPro ? 'classic' : s.id
}

let injected = false
export function ensureBubbleCss() {
  if (injected || typeof document === 'undefined') return
  injected = true
  const el = document.createElement('style')
  el.setAttribute('data-bubble-css', '1')
  el.textContent = `
@keyframes bbShift{0%{background-position:0% 50%}100%{background-position:200% 50%}}
@keyframes bbShine{0%{background-position:-160% 0,0 0}100%{background-position:260% 0,0 0}}
@keyframes bbPulse{0%,100%{box-shadow:0 4px 14px rgba(var(--bb),.28)}50%{box-shadow:0 4px 22px rgba(var(--bb),.6)}}
@keyframes bbGlow{0%,100%{box-shadow:0 0 6px rgba(var(--bb),.35),0 0 0 rgba(var(--bb),0)}50%{box-shadow:0 0 16px rgba(var(--bb),.85),0 0 28px rgba(var(--bb),.35)}}
@media (prefers-reduced-motion:reduce){.bb-anim{animation:none!important}}`
  document.head.appendChild(el)
}

const SHINE = 'linear-gradient(110deg,transparent 35%,rgba(255,255,255,0.42) 50%,transparent 65%)'

// Returns the inline style for a text-like bubble. `tail` = corner that is squarer.
export function bubbleBox(id, mine, { grouped = false } = {}) {
  ensureBubbleCss()
  const radius = mine
    ? `20px ${grouped ? 20 : 20}px 6px 20px`
    : `${grouped ? 20 : 6}px 20px 20px 6px`
  if (!mine && (!id || id === 'classic')) {
    return {
      background: 'rgba(255,255,255,0.09)',
      border: '1px solid rgba(255,255,255,0.07)',
      borderRadius: radius, color: '#fff',
      boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
    }
  }
  const s = getBubble(id)
  const base = {
    border: s.border || 'none', borderRadius: radius,
    color: s.dark ? '#1a1306' : '#fff',
    boxShadow: `0 4px 14px rgba(${s.glow},0.28)`,
    '--bb': s.glow,
  }
  if (s.anim === 'shift') return { ...base, background: s.bg, backgroundSize: '200% 100%', animation: 'bbShift 6s linear infinite' }
  if (s.anim === 'shine') return { ...base, background: `${SHINE}, ${s.bg}`, backgroundSize: '250% 100%, 100% 100%', backgroundRepeat: 'no-repeat', animation: 'bbShine 3.6s ease-in-out infinite' }
  if (s.anim === 'pulse') return { ...base, background: s.bg, animation: 'bbPulse 2.8s ease-in-out infinite' }
  if (s.anim === 'glow')  return { ...base, background: s.bg, animation: 'bbGlow 2.4s ease-in-out infinite' }
  return { ...base, background: s.bg }
}

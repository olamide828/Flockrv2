// Live chat wallpapers. Free ones are open to everyone; the rest are Pro seller perks.
// Keep ids in sync with ConversationController::THEME_FREE / THEME_PRO.
export const LIVE_WALLPAPERS = [
  { id: 'bubbles',   label: 'Bubbles',     pro: false, swatch: 'radial-gradient(circle at 30% 70%,rgba(255,107,53,.45),transparent 45%),radial-gradient(circle at 70% 30%,rgba(255,107,53,.3),transparent 40%),#14100e' },
  { id: 'drift',     label: 'Dust',        pro: false, swatch: 'radial-gradient(circle at 50% 50%,rgba(255,255,255,.18),transparent 60%),#111' },
  { id: 'aurora',    label: 'Aurora',      pro: false,  swatch: 'linear-gradient(160deg,#04141f,#0b3d4a 45%,#2d1b69)' },
  { id: 'nebula',    label: 'Nebula',      pro: false,  swatch: 'radial-gradient(circle at 30% 30%,#7c3aed88,transparent 55%),radial-gradient(circle at 75% 70%,#ec489988,transparent 55%),#07061a' },
  { id: 'lavaLamp',  label: 'Lava lamp',   pro: false,  swatch: 'radial-gradient(circle at 35% 70%,#fb923c,transparent 40%),radial-gradient(circle at 65% 30%,#f43f5e,transparent 40%),#1a0b12' },
  { id: 'ocean',     label: 'Ocean waves', pro: false,  swatch: 'linear-gradient(180deg,#07203a,#0e6ba8 70%,#38bdf8)' },
  { id: 'sakura',    label: 'Sakura',      pro: false,  swatch: 'linear-gradient(180deg,#2a1020,#5b2145)' },
  { id: 'neonCity',  label: 'Neon city',   pro: false,  swatch: 'linear-gradient(180deg,#1a0536,#7c1d6f 55%,#0b0316 56%)' },
  { id: 'rainGlass', label: 'Rainy window',pro: false,  swatch: 'linear-gradient(180deg,#0b1a2b,#1e3a5f)' },
  { id: 'galaxy',    label: 'Galaxy',      pro: false,  swatch: 'radial-gradient(circle at 50% 50%,#c4b5fd88,#1e1b4b 45%,#05030f)' },
  { id: 'fireflies', label: 'Fireflies',   pro: false,  swatch: 'linear-gradient(180deg,#04110a,#0f2a1a)' },
  { id: 'snowGlobe', label: 'Snowfall',    pro: false,  swatch: 'linear-gradient(180deg,#0b1830,#26456e)' },

  // ── Pro seller wallpapers (30 more) ──
  { id: 'sunsetBlur', label: 'Sunset haze', pro: true,  swatch: 'linear-gradient(135deg,#7c2d12,#be185d,#4c1d95)' },
  { id: 'oceanBlur', label: 'Deep blue', pro: true,  swatch: 'linear-gradient(135deg,#0c4a6e,#0891b2,#155e75)' },
  { id: 'forestMist', label: 'Forest mist', pro: true,  swatch: 'linear-gradient(135deg,#052e16,#15803d,#0f766e)' },
  { id: 'cherryBlur', label: 'Cherry glow', pro: true,  swatch: 'linear-gradient(135deg,#4c0519,#be123c,#9d174d)' },
  { id: 'goldenHour', label: 'Golden hour', pro: true,  swatch: 'linear-gradient(135deg,#78350f,#d97706,#facc15)' },
  { id: 'midnightBlue', label: 'Midnight', pro: true,  swatch: 'linear-gradient(135deg,#020617,#1e3a8a,#312e81)' },
  { id: 'cottonCandy', label: 'Cotton candy', pro: true,  swatch: 'linear-gradient(135deg,#f9a8d4,#a5b4fc,#93c5fd)' },
  { id: 'emberGlow', label: 'Ember glow', pro: true,  swatch: 'linear-gradient(135deg,#450a0a,#b91c1c,#ea580c)' },
  { id: 'mintFresh', label: 'Mint fresh', pro: true,  swatch: 'linear-gradient(135deg,#064e3b,#14b8a6,#a7f3d0)' },
  { id: 'violetHaze', label: 'Violet haze', pro: true,  swatch: 'linear-gradient(135deg,#2e1065,#7c3aed,#c026d3)' },
  { id: 'hearts', label: 'Floating hearts', pro: true,  swatch: 'linear-gradient(180deg,#2a0a1a,#5a1034)' },
  { id: 'starRain', label: 'Golden stars', pro: true,  swatch: 'linear-gradient(180deg,#0a0a14,#1a1530)' },
  { id: 'autumn', label: 'Autumn leaves', pro: true,  swatch: 'linear-gradient(180deg,#2b1405,#6b2f0a)' },
  { id: 'confettiParty', label: 'Confetti party', pro: true,  swatch: 'linear-gradient(180deg,#1a0b2e,#3b1260)' },
  { id: 'emberRise', label: 'Rising embers', pro: true,  swatch: 'linear-gradient(180deg,#120404,#4a1208)' },
  { id: 'lanterns', label: 'Sky lanterns', pro: true,  swatch: 'linear-gradient(180deg,#050a1f,#1a1f4a)' },
  { id: 'rainNight', label: 'Night rain', pro: true,  swatch: 'linear-gradient(180deg,#05080f,#101c33)' },
  { id: 'sparkle', label: 'Glitter', pro: true,  swatch: 'linear-gradient(180deg,#0a0a0a,#1c1608)' },
  { id: 'bubbleSea', label: 'Bubble sea', pro: true,  swatch: 'linear-gradient(180deg,#06304f,#0b5d8a)' },
  { id: 'dandelion', label: 'Dandelion', pro: true,  swatch: 'linear-gradient(180deg,#0a3b3b,#14706e)' },
  { id: 'notes', label: 'Music notes', pro: true,  swatch: 'linear-gradient(180deg,#1b0a35,#3c1170)' },
  { id: 'snowflakes', label: 'Snowflakes', pro: true,  swatch: 'linear-gradient(180deg,#0a1a38,#274a7a)' },
  { id: 'fireworks', label: 'Fireworks', pro: true,  swatch: 'linear-gradient(180deg,#02020c,#101040)' },
  { id: 'matrix', label: 'Code rain', pro: true,  swatch: 'linear-gradient(180deg,#000,#032b0d)' },
  { id: 'equalizer', label: 'Equalizer', pro: true,  swatch: 'linear-gradient(180deg,#0b0620,#2a0a4a)' },
  { id: 'sunsetWaves', label: 'Sunset waves', pro: true,  swatch: 'linear-gradient(180deg,#ff7e5f,#b8336a 55%,#2b1055)' },
  { id: 'ripples', label: 'Ripples', pro: true,  swatch: 'linear-gradient(180deg,#04222a,#0a4a55)' },
  { id: 'storm', label: 'Thunderstorm', pro: true,  swatch: 'linear-gradient(180deg,#0a0d14,#262d3d)' },
  { id: 'mountains', label: 'Mountains', pro: true,  swatch: 'linear-gradient(180deg,#2a1b4a,#c2410c 75%,#1a1030)' },
  { id: 'orbits', label: 'Orbits', pro: true,  swatch: 'radial-gradient(circle,#4c1d95,#05030f 70%)' },
]
export const FREE_THEME_IDS = ['off', ...LIVE_WALLPAPERS.filter(w => !w.pro).map(w => w.id)]
export const PRO_THEME_IDS = LIVE_WALLPAPERS.filter(w => w.pro).map(w => w.id)
// Old theme names people may still have saved
export const LEGACY_THEME = { neonGrid: 'neonCity', rain: 'rainGlass', embers: 'lavaLamp', snowfall: 'snowGlobe', confetti: 'aurora', starfield: 'galaxy', meteor: 'galaxy', petals: 'sakura' }

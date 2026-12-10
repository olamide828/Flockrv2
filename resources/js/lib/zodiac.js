// Western zodiac by month/day. Notes are light and kind on purpose: this is for fun, not fortune telling.
const SIGNS = [
  { id: 'capricorn',   name: 'Capricorn',   sym: '♑', from: [12, 22], to: [1, 19],  note: 'Capricorns are known for patience and drive. The long game is yours.' },
  { id: 'aquarius',    name: 'Aquarius',    sym: '♒', from: [1, 20],  to: [2, 18],  note: 'Aquarians are known for original ideas. Keep trusting your own way of seeing things.' },
  { id: 'pisces',      name: 'Pisces',      sym: '♓', from: [2, 19],  to: [3, 20],  note: 'Pisces are known for imagination and heart. Your creativity is your superpower.' },
  { id: 'aries',       name: 'Aries',       sym: '♈', from: [3, 21],  to: [4, 19],  note: 'Aries are known for courage and a fast start. Go first, the rest will follow.' },
  { id: 'taurus',      name: 'Taurus',      sym: '♉', from: [4, 20],  to: [5, 20],  note: 'Taurus are known for steady hands and good taste. Quality always shows.' },
  { id: 'gemini',      name: 'Gemini',      sym: '♊', from: [5, 21],  to: [6, 20],  note: 'Geminis are known for wit and curiosity. Keep asking, keep sharing.' },
  { id: 'cancer',      name: 'Cancer',      sym: '♋', from: [6, 21],  to: [7, 22],  note: 'Cancers are known for care and loyalty. People feel at home around you.' },
  { id: 'leo',         name: 'Leo',         sym: '♌', from: [7, 23],  to: [8, 22],  note: 'Leos are known for warmth and presence. You were made to be seen.' },
  { id: 'virgo',       name: 'Virgo',       sym: '♍', from: [8, 23],  to: [9, 22],  note: 'Virgos are known for care and precision. The details you notice matter.' },
  { id: 'libra',       name: 'Libra',       sym: '♎', from: [9, 23],  to: [10, 22], note: 'Libras are known for balance and charm. You bring people together.' },
  { id: 'scorpio',     name: 'Scorpio',     sym: '♏', from: [10, 23], to: [11, 21], note: 'Scorpios are known for focus and depth. When you commit, you really commit.' },
  { id: 'sagittarius', name: 'Sagittarius', sym: '♐', from: [11, 22], to: [12, 21], note: 'Sagittarians are known for optimism and adventure. Aim high and enjoy the ride.' },
]

export function zodiacFor(month, day) {
  if (!month || !day) return null
  const v = month * 100 + day
  return SIGNS.find(s => {
    const a = s.from[0] * 100 + s.from[1], b = s.to[0] * 100 + s.to[1]
    return a <= b ? v >= a && v <= b : v >= a || v <= b
  }) || null
}

export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
export const daysIn = (month, year) => month ? new Date(year || 2000, month, 0).getDate() : 31 // year 2000 allows 29 Feb

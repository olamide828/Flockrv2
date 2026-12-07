import { RiTrophyFill, RiFireFill } from 'react-icons/ri'

// Fun animated level + streak chips. Flame flickers and glows, trophy shines,
// and a small bar shows progress toward the next level when available.
export default function LevelStreakChip({ gamification }) {
    if (!gamification) return null
    const { level, streak_days } = gamification
    const pct = Math.max(0, Math.min(100, Number(gamification.level_progress ?? gamification.xp_progress ?? 0)))
    const hot = streak_days >= 7

    return (
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <style>{`
                @keyframes lsShine { 0% { transform: translateX(-120%) skewX(-20deg) } 60%,100% { transform: translateX(260%) skewX(-20deg) } }
                @keyframes lsBob { 0%,100% { transform: translateY(0) rotate(-6deg) } 50% { transform: translateY(-2px) rotate(6deg) } }
                @keyframes lsFlame { 0%,100% { transform: scale(1) rotate(-4deg) } 25% { transform: scale(1.18,1.05) rotate(3deg) } 50% { transform: scale(0.94,1.15) rotate(-2deg) } 75% { transform: scale(1.1) rotate(4deg) } }
                @keyframes lsGlow { 0%,100% { box-shadow: 0 0 0 rgba(251,146,60,0) } 50% { box-shadow: 0 0 14px rgba(251,146,60,0.55) } }
                @keyframes lsPop { 0% { transform: scale(.7); opacity: 0 } 70% { transform: scale(1.08) } 100% { transform: scale(1); opacity: 1 } }
                @media (prefers-reduced-motion: reduce) { .ls-anim, .ls-anim * { animation: none !important } }
            `}</style>
            <span className="ls-anim" style={{ position: 'relative', overflow: 'hidden', display: 'inline-flex', flexDirection: 'column', gap: 3, padding: '5px 12px', background: 'linear-gradient(135deg,rgba(255,107,53,0.22),rgba(251,191,36,0.14))', border: '1px solid rgba(255,107,53,0.4)', borderRadius: 14, color: '#FFB48A', fontSize: 11, fontWeight: 800, animation: 'lsPop .5s ease both' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <RiTrophyFill size={13} color="#FBBF24" style={{ animation: 'lsBob 2.4s ease-in-out infinite' }} /> Level {level}
                </span>
                {pct > 0 && (
                    <span style={{ height: 3, borderRadius: 3, background: 'rgba(255,255,255,0.15)', overflow: 'hidden' }}>
                        <span style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg,#FF6B35,#FBBF24)', borderRadius: 3, transition: 'width .8s ease' }} />
                    </span>
                )}
                <span style={{ position: 'absolute', top: 0, bottom: 0, width: 24, background: 'rgba(255,255,255,0.3)', animation: 'lsShine 3.2s ease-in-out infinite', pointerEvents: 'none' }} />
            </span>
            {streak_days > 0 && (
                <span className="ls-anim" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px', background: hot ? 'linear-gradient(135deg,rgba(239,68,68,0.25),rgba(251,146,60,0.2))' : 'rgba(251,146,60,0.12)', border: `1px solid ${hot ? 'rgba(239,68,68,0.5)' : 'rgba(251,146,60,0.35)'}`, borderRadius: 14, color: '#FDBA74', fontSize: 11, fontWeight: 800, animation: `lsPop .5s .1s ease both${hot ? ', lsGlow 2s ease-in-out infinite' : ''}` }}>
                    <RiFireFill size={14} color={hot ? '#EF4444' : '#FB923C'} style={{ transformOrigin: '50% 90%', animation: 'lsFlame 1.1s ease-in-out infinite' }} /> {streak_days} day{streak_days !== 1 ? 's' : ''}{hot ? ' 🔥' : ''}
                </span>
            )}
        </div>
    )
}

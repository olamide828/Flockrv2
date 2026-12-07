import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import useHoldSpeed from '@/Components/Video/useHoldSpeed';
import PhotoCarousel from '@/Components/Video/PhotoCarousel';
import usePhotoSound from '@/Components/Video/usePhotoSound';
import {
    RiArrowLeftLine,
    RiBookmarkFill,
    RiBookmarkLine,
    RiChat1Line,
    RiCheckLine,
    RiCloseFill,
    RiCloseLine,
    RiDownload2Line,
    RiFacebookCircleLine,
    RiHeartFill,
    RiHeartLine,
    RiInstagramLine,
    RiLink,
    RiLoader4Line,
    RiMapPinLine,
    RiMoreLine,
    RiSearchLine,
    RiSendPlaneFill,
    RiShareForwardLine,
    RiShoppingBag2Line,
    RiTelegramLine,
    RiTwitterXLine,
    RiVolumeMuteLine,
    RiVolumeUpLine,
    RiWhatsappLine,
    RiRedditLine,
    RiFlag2Line,
    RiShieldCheckLine,
    RiChatSmile3Line,
    RiSparkling2Line,
  RiStarFill,
  RiFullscreenLine, RiFullscreenExitLine } from 'react-icons/ri';
import ReportVideoModal from './ReportVideoModal';
import CommentSheet from '../../Components/Video/CommentSheet';
import Toast from '@/Components/Toast'
import VerifiedBadge from '@/Components/VerifiedBadge';
import VideoSeekBar from '@/Components/VideoSeekBar'
import { hasUserInteracted, onFirstInteraction, markInteracted } from '@/lib/videoAutoplay';
import { wantsSound, setWantsSound, useWantsSound } from '@/lib/soundPref';
import { useLikeAnimation, LikeAnimationOverlay } from '@/Components/LikeAnimation';

// A phone double-tap is often 300-350ms apart; a shorter window made the 1st tap pause before the 2nd arrived.
const DOUBLE_TAP_MS = 380
import { useVideoSeek } from '@/lib/useVideoSeek';
import { ensurePlaying } from '@/lib/ensurePlaying';
import { useHlsVideo } from '@/lib/useHlsVideo';
import ChirpAnalysisSheet from '@/Components/Chirp/ChirpAnalysisSheet';
import TextOverlays from '@/Components/Video/TextOverlays';
import Avatar from '@/Components/Media/Avatar';
import SoundMarquee from '@/Components/Video/SoundMarquee';
import { ENHANCE_CSS } from '@/lib/media';
import SharePanel, { recordExternalShare } from '@/Components/Share/SharePanel';
import PhotoDownloadSheet from '@/Components/Video/PhotoDownloadSheet';
const soundHref = (v) => (v.sound_credit ? (v.sound_credit.path || `/sound/${v.sound_credit.id}`) : v.allow_sound_reuse ? `/sound/from-video/${v.ulid}` : null);

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const fmt = (n) => {
    const num = Number(n ?? 0);
    if (isNaN(num)) return '0';
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
    if (num >= 1_000) return (num / 1_000).toFixed(1) + 'K';
    return String(num);
};
const timeAgo = (d) => {
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 60) return 'now';
    if (s < 3600) return `${Math.floor(s / 60)}m`;
    if (s < 86400) return `${Math.floor(s / 3600)}h`;
    return new Date(d).toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
};
const postedDate = (d) => {
    if (!d) return '';
    return new Date(d).toLocaleDateString('en-NG', { month: 'short', day: 'numeric', year: 'numeric' });
};

function MoreSheet({ onClose, onReport, videoRef, videoUlid, onImmersive }) {
    const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2]
    const [currentSpeed, setCurrentSpeed] = useState(videoRef.current?.playbackRate ?? 1)

    const setSpeed = (s) => {
        if (videoRef.current) videoRef.current.playbackRate = s
        setCurrentSpeed(s)
    }

    return (
        <>
            <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 49, background: 'rgba(0,0,0,0.5)' }} />
            <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 50, background: 'rgba(18,18,18,0.98)', backdropFilter: 'blur(24px)', borderRadius: '20px 20px 0 0', borderTop: '1px solid rgba(255,255,255,0.08)', animation: 'slideUp 0.28s cubic-bezier(0.32,0.72,0,1)', paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}>
                <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 2px' }}>
                    <div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 16px 14px' }}>
                    <span style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Video Options</span>
                    <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', cursor: 'pointer', color: '#fff', width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <RiCloseLine size={18} />
                    </button>
                </div>
                <div style={{ padding: '0 16px 18px' }}>
                    <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 10px' }}>Playback Speed</p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {speeds.map(s => (
                            <button key={s} onClick={() => setSpeed(s)}
                                style={{ padding: '8px 16px', borderRadius: 999, border: `1px solid ${currentSpeed === s ? '#FF6B35' : 'rgba(255,255,255,0.1)'}`, background: currentSpeed === s ? 'rgba(255,107,53,0.15)' : 'rgba(255,255,255,0.04)', color: currentSpeed === s ? '#FF6B35' : '#fff', fontSize: 13, fontWeight: currentSpeed === s ? 700 : 400, cursor: 'pointer' }}>
                                {s === 1 ? 'Normal' : `${s}x`}
                            </button>
                        ))}
                    </div>
                </div>
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', padding: '4px 0' }}>
                    {onImmersive && (
            <button onClick={() => { onClose(); onImmersive() }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 16px', background: 'none', border: 'none', cursor: 'pointer', color: '#fff', fontSize: 14, fontWeight: 600 }}>
              <RiFullscreenLine size={18} /> Full screen (hide buttons)
            </button>
          )}
          <button onClick={() => { onClose(); onReport(); }}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 16px', background: 'none', border: 'none', cursor: 'pointer', color: '#EF4444', fontSize: 14, fontWeight: 600 }}>
                        <RiFlag2Line size={18} /> Report video
                    </button>
                    <button onClick={() => { onClose(); router.visit(`/copyright?video=${videoUlid}`); }}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '14px 16px', background: 'none', border: 'none', cursor: 'pointer', color: '#fff', fontSize: 14, fontWeight: 600 }}>
                        <RiShieldCheckLine size={18} /> Copyright / content removal
                    </button>
                </div>
            </div>
        </>
    )
}

// ─────────────────────────────────────────────────────────────────────────────
// useVideoDownload — server-side watermark download hook
// ─────────────────────────────────────────────────────────────────────────────
function useVideoDownload(video) {
    const [showPhotoDl, setShowPhotoDl] = useState(false);
    const [dlState, setDlState] = useState('idle'); // idle | preparing | processing | done | error
    const [dlProgress, setDlProgress] = useState(null); // 0-99 while the server prepares the file
    const pollTimer = useRef(null);

    const stopPolling = () => {
        if (pollTimer.current) { clearInterval(pollTimer.current); pollTimer.current = null; }
    };

    const triggerBrowserDownload = useCallback(async (url, jobKey) => {
        try {
            const res  = await fetch(url, { mode: 'cors' });
            const blob = await res.blob();
            const burl = URL.createObjectURL(blob);
            const a    = document.createElement('a');
            a.href     = burl;
            a.download = `flockr-${video.user?.username ?? 'video'}-${video.ulid ?? Date.now()}.mp4`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(burl), 10_000);
            setDlState('done');
            setTimeout(() => setDlState('idle'), 4000);
            axios.delete(`/api/videos/download/cleanup?job_key=${encodeURIComponent(jobKey)}`).catch(() => {});
        } catch {
            setDlState('error');
            setTimeout(() => setDlState('idle'), 4000);
        }
    }, [video.user?.username, video.ulid]);

    const download = useCallback(async () => {
        // photo posts: pick which photos to save (the server stamps each with the watermark)
        if (video.media_type === 'photos') { setShowPhotoDl(true); return; }
        if (dlState !== 'idle' && dlState !== 'error') return;
        setDlState('preparing');
        setDlProgress(null);
        stopPolling();
        try {
            const { data } = await axios.post(
                `/api/videos/${video.ulid}/download/prepare`,
                {},
                { withCredentials: true }
            );
            const jobKey = data.job_key;
            if (data.status === 'done' && data.url) {
                await triggerBrowserDownload(data.url, jobKey);
                return;
            }
            setDlState('processing');
            pollTimer.current = setInterval(async () => {
                try {
                    const { data: poll } = await axios.get(
                        `/api/videos/download/status?job_key=${encodeURIComponent(jobKey)}`,
                        { withCredentials: true }
                    );
                    if (typeof poll.progress === 'number') setDlProgress(poll.progress);
                    if (poll.status === 'done' && poll.url) {
                        stopPolling();
                        await triggerBrowserDownload(poll.url, jobKey);
                    } else if (poll.status === 'error') {
                        stopPolling();
                        setDlState('error');
                        setTimeout(() => setDlState('idle'), 4000);
                    }
                } catch {
                    stopPolling();
                    setDlState('error');
                    setTimeout(() => setDlState('idle'), 4000);
                }
            }, 2000);
            setTimeout(() => {
                if (pollTimer.current) {
                    stopPolling();
                    setDlState('error');
                    setTimeout(() => setDlState('idle'), 4000);
                }
            }, 300_000);
        } catch {
            setDlState('error');
            setTimeout(() => setDlState('idle'), 4000);
        }
    }, [dlState, video.ulid, triggerBrowserDownload]);

    return { download, dlState, dlProgress, showPhotoDl, setShowPhotoDl };
}

// ─────────────────────────────────────────────────────────────────────────────
// SideBtn
// ─────────────────────────────────────────────────────────────────────────────
const SideBtn = ({ onClick, children, label, btnRef }) => (
    <button ref={btnRef} onClick={onClick} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.7))' }}>{children}</div>
        {label !== undefined && label !== '' && <span style={{ color: '#fff', fontSize: 12, fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.9)', marginTop: 1 }}>{label}</span>}
    </button>
);

// ─────────────────────────────────────────────────────────────────────────────
// ExpandableDescription
// ─────────────────────────────────────────────────────────────────────────────
const ExpandableDescription = ({ text, maxLines = 2 }) => {
    const [expanded, setExpanded] = useState(false);
    if (!text) return null;
    const isLong = text.length > 100;
    if (!isLong || expanded) {
        return (
            <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, margin: 0, lineHeight: 1.4 }}>
                {text}
                {expanded && isLong && (
                    <button onClick={e => { e.stopPropagation(); setExpanded(false); }} style={{ background: 'none', border: 'none', color: '#FF6B35', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: '0 0 0 4px' }}>less</button>
                )}
            </p>
        );
    }
    return (
        <div>
            <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, margin: 0, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: maxLines, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{text}</p>
            <button onClick={e => { e.stopPropagation(); setExpanded(true); }} style={{ background: 'none', border: 'none', color: '#FF6B35', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: '2px 0 0', display: 'block' }}>see more</button>
        </div>
    );
};

const DescriptionPanel = ({ text }) => {
    const [expanded, setExpanded] = useState(false)
    const isLong = text.length > 150

    return (
        <div>
            <div style={{
                maxHeight: expanded ? 120 : 'auto',
                overflowY: expanded ? 'auto' : 'visible',
                paddingRight: expanded ? 4 : 0,
            }}>
                <p style={{
                    color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 1.5, margin: 0,
                    whiteSpace: 'pre-wrap',
                    display: !expanded && isLong ? '-webkit-box' : 'block',
                    WebkitLineClamp: !expanded && isLong ? 3 : 'unset',
                    WebkitBoxOrient: 'vertical',
                    overflow: !expanded && isLong ? 'hidden' : 'visible',
                }}>
                    {text}
                </p>
            </div>
            {isLong && (
                <button onClick={() => setExpanded(e => !e)} style={{ background: 'none', border: 'none', color: '#FF6B35', fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: '4px 0 0', display: 'block' }}>
                    {expanded ? 'Show less' : 'Show more'}
                </button>
            )}
        </div>
    )
}

// ─────────────────────────────────────────────────────────────────────────────
// ProductRow
// ─────────────────────────────────────────────────────────────────────────────
const ProductRow = ({ product }) => {
    const sellerUsername = product.seller?.username
    const href = sellerUsername
        && `/@${sellerUsername}/products/${product.slug ?? product.id}`

    return (
        <Link href={href}>
            <button style={{ display: 'flex', gap: 12, alignItems: 'center', width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', cursor: 'pointer' }}>
                <div style={{ width: 52, height: 52, borderRadius: 10, background: 'rgba(255,255,255,0.06)', overflow: 'hidden', flexShrink: 0 }}>
                    {product.primary_image && <img src={product.primary_image} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ color: '#fff', fontWeight: 600, fontSize: 13, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{product.name}</p>
                    <p style={{ color: '#FF6B35', fontWeight: 700, fontSize: 14, margin: '3px 0 0' }}>₦{Number(product.price).toLocaleString()}</p>
                </div>
                <div style={{ padding: '7px 14px', background: '#FF6B35', borderRadius: 999, color: '#fff', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>Buy</div>
            </button>
        </Link>
    )
}

// ─────────────────────────────────────────────────────────────────────────────
// ShareSheet
// ─────────────────────────────────────────────────────────────────────────────
const ShareSheet = ({ videoUrl, videoTitle, videoId, signedIn, onShared, preview, onClose, onDownload, dlState, dlProgress }) => {
    const [copied, setCopied] = useState(false);
    const countExternal = () => { if (signedIn && videoId) recordExternalShare('video', videoId, onShared); };
    const encodedUrl   = encodeURIComponent(videoUrl);
    const encodedTitle = encodeURIComponent(videoTitle || 'Check this out on Flockr');

    const handleCopy = async () => {
        await navigator.clipboard.writeText(videoUrl).catch(() => {});
        countExternal();
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const canNativeShare = typeof navigator !== 'undefined' && !!navigator.share;

    const dlLabel = { idle: 'Download', preparing: 'Preparing…', processing: dlProgress != null ? `Processing ${dlProgress}%` : 'Processing…', done: '✓ Saved!', error: 'Retry' }[dlState] ?? 'Download';
    const dlColor = { idle: '#fff', preparing: 'rgba(255,255,255,0.4)', processing: 'rgba(255,255,255,0.4)', done: '#10B981', error: '#EF4444' }[dlState] ?? '#fff';
    const dlBg    = { idle: 'rgba(255,255,255,0.06)', preparing: 'rgba(255,255,255,0.04)', processing: 'rgba(255,255,255,0.04)', done: 'rgba(16,185,129,0.12)', error: 'rgba(239,68,68,0.12)' }[dlState] ?? 'rgba(255,255,255,0.06)';
    const dlBusy  = dlState === 'preparing' || dlState === 'processing';

    const opts = [
        { label: 'WhatsApp',   Icon: RiWhatsappLine,       color: '#25D366', bg: 'rgba(37,211,102,0.12)',  href: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}` },
        { label: 'Facebook',   Icon: RiFacebookCircleLine, color: '#1877F2', bg: 'rgba(24,119,242,0.12)',  href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}` },
        { label: 'Telegram',   Icon: RiTelegramLine,       color: '#26A5E4', bg: 'rgba(38,165,228,0.12)',  href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}` },
        { label: 'X (Twitter)',Icon: RiTwitterXLine,       color: '#fff',    bg: 'rgba(255,255,255,0.08)', href: `https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}` },
        { label: 'Reddit',     Icon: RiRedditLine,         color: '#FF4500', bg: 'rgba(255,69,0,0.12)',    href: `https://reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}` },
        { label: 'Instagram',  Icon: RiInstagramLine,      color: '#E1306C', bg: 'rgba(225,48,108,0.12)', href: null, onClick: handleCopy },
        ...(canNativeShare ? [{ label: 'More', Icon: RiShareForwardLine, color: '#FF6B35', bg: 'rgba(255,107,53,0.12)', href: null, onClick: () => navigator.share({ title: videoTitle || 'Flockr', url: videoUrl }).then(countExternal).catch(() => {}) }] : []),
        { label: dlLabel, Icon: RiDownload2Line, color: dlColor, bg: dlBg, href: null, onClick: dlBusy ? undefined : onDownload, busy: dlBusy },
    ];

    return (
        <>
            <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 49, background: 'rgba(0,0,0,0.5)' }} />
            <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 50, background: 'rgba(18,18,18,0.98)', backdropFilter: 'blur(24px)', borderRadius: '20px 20px 0 0', borderTop: '1px solid rgba(255,255,255,0.08)', animation: 'slideUp 0.28s cubic-bezier(0.32,0.72,0,1)', paddingBottom: 'env(safe-area-inset-bottom, 16px)' }}>
                <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 2px' }}>
                    <div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 16px 16px' }}>
                    <span style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Share</span>
                    <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', cursor: 'pointer', color: '#fff', width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RiCloseLine size={18} /></button>
                </div>
                {signedIn && videoId && <SharePanel type="video" id={videoId} onShared={onShared} preview={preview} />}
                {signedIn && <div style={{ padding: '2px 20px 8px', color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>SHARE TO</div>}
                <div style={{ display: 'flex', gap: 20, padding: '0 20px 24px', overflowX: 'auto', scrollbarWidth: 'none' }}>
                    {opts.map(o => {
                        const { Icon } = o;
                        return (
                            <button key={o.label}
                                onClick={() => { if (o.onClick) { o.onClick(); return; } if (o.href) { countExternal(); window.open(o.href, '_blank', 'noopener,noreferrer'); } }}
                                disabled={o.busy}
                                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: o.busy ? 'default' : 'pointer', flexShrink: 0, opacity: o.busy ? 0.6 : 1 }}>
                                <div style={{ width: 56, height: 56, borderRadius: 16, background: o.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${o.color}22` }}>
                                    {o.busy
                                        ? <RiLoader4Line size={26} color={o.color} style={{ animation: 'spin 0.8s linear infinite' }} />
                                        : <Icon size={26} color={o.color} />
                                    }
                                </div>
                                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, whiteSpace: 'nowrap' }}>{o.label}</span>
                            </button>
                        );
                    })}
                </div>
                <div style={{ margin: '0 16px 20px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <RiLink size={18} color="rgba(255,255,255,0.4)" style={{ flexShrink: 0 }} />
                    <span style={{ flex: 1, color: 'rgba(255,255,255,0.4)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{videoUrl}</span>
                    <button onClick={handleCopy} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 999, background: copied ? 'rgba(16,185,129,0.15)' : '#FF6B35', border: 'none', cursor: 'pointer', color: '#fff', fontSize: 12, fontWeight: 700, flexShrink: 0, transition: 'background 0.2s' }}>
                        {copied ? <><RiCheckLine size={13} /> Copied!</> : 'Copy link'}
                    </button>
                </div>
            </div>
        </>
    );
};

// ─────────────────────────────────────────────────────────────────────────────
// VideoSlide — one full-screen slide
// ─────────────────────────────────────────────────────────────────────────────
function VideoSlide({ video, isActive, showBackBtn = false, onBack, onChatSearch }) {
    const { auth } = usePage().props;
    const [immersive, setImmersive] = useState(false);
    const videoRef        = useRef(null);
    const watchStartRef   = useRef(null);
    const viewTimerRef    = useRef(null);
    const tapTimerRef     = useRef(null);
    const unmuteUnsubRef  = useRef(null);
    const likeBtnRef      = useRef(null);
    const lastTap         = useRef(0);
    const userPausedRef   = useRef(false);
    const swipeStartRef = useRef(null);
    const hold = useHoldSpeed(videoRef);
    const isPhotos = video.media_type === 'photos';
    const photoSound = usePhotoSound(video, !!isActive);

    const [playing,       setPlaying]       = useState(false);
    const [muted,         setMuted]         = useState(true);
    const [progress,      setProgress]      = useState(0);
    const [loading,       setLoading]       = useState(true);
    const [showPP,        setShowPP]        = useState(false);
    const [liked,         setLiked]         = useState(video.is_liked ?? false);
    const [likesCount,    setLikesCount]    = useState(Number(video.likes_count ?? 0));
    const [saved,         setSaved]         = useState(video.is_saved ?? false);
    const [savesCount,    setSavesCount]    = useState(Number(video.saves_count ?? 0));
    const [sharesCount,   setSharesCount]   = useState(Number(video.shares_count ?? 0));
    const [followed,      setFollowed]      = useState(video.is_following ?? false);
    const [commentsCount, setCommentsCount] = useState(Number(video.comments_count ?? 0));
    const [tab,           setTab]           = useState('comments');
    const [mobileSheet,   setMobileSheet]   = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('comment')) ? 'comments' : null);
    const [toast,    setToast]    = useState(null)
    const [duration, setDuration] = useState(0)
    const [videoSize, setVideoSize] = useState(null)

    const [moreSheetOpen, setMoreSheetOpen] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [chirpMode, setChirpMode] = useState(null);

    const { bursts: likeBursts, trigger: triggerLikeAnim } = useLikeAnimation()

    const { download, dlState, dlProgress, showPhotoDl, setShowPhotoDl } = useVideoDownload(video);


    const isOwner     = auth?.user?.id === video.user_id;
    const hasProducts = video.is_for_sale && video.products?.length > 0;
    const videoSrc    = video.video_stream_url ?? video.hls_url ?? video.video_url;
    const videoUrl    = typeof window !== 'undefined' ? `${window.location.origin}/@${video.user?.username ?? 'flockr'}/video/${video.ulid}` : '';
    
    useHlsVideo(videoRef, isActive ? videoSrc : null);

      // Photo posts have no <video>, so the normal view timer never ran: count a view after 5s on screen (or when you scroll away after 3s+)
    useEffect(() => {
      if (!isPhotos || !isActive) return undefined
      const t0 = Date.now()
      let sent = false
      const send = () => {
        if (sent) return
        const secs = Math.round((Date.now() - t0) / 1000)
        if (secs < 3) return
        sent = true
        axios.post(`/api/videos/${video.ulid}/view`, { watch_seconds: secs, session_id: null }, { withCredentials: true }).catch(() => {})
      }
      const timer = setTimeout(send, 5000)
      return () => { clearTimeout(timer); send() }
    }, [isPhotos, isActive, video.ulid])

    useEffect(() => {
        const el = videoRef.current
        if (!el) return

        if (isActive) {
            unmuteUnsubRef.current?.()
            unmuteUnsubRef.current = null
            userPausedRef.current = false

            if (wantsSound()) {
                el.muted = false
                setMuted(false)
                el.play().then(() => setPlaying(true)).catch(() => {
                    el.muted = true; setMuted(true)
                    el.play().then(() => setPlaying(true)).catch(() => {})
                })
            } else {
                el.muted = true
                setMuted(true)
                el.play().then(() => setPlaying(true)).catch(() => {})
                unmuteUnsubRef.current = onFirstInteraction(() => {
                    if (videoRef.current === el) { el.muted = false; setMuted(false); setWantsSound(true) }
                })
            }

            watchStartRef.current = Date.now()
            viewTimerRef.current = setTimeout(() => {
                const secs = Math.round((Date.now() - watchStartRef.current) / 1000)
                if (secs >= 3) {
                    axios.post(`/api/videos/${video.ulid}/view`, { watch_seconds: secs, session_id: null }, { withCredentials: true }).catch(() => {})
                    watchStartRef.current = null
                }
            }, 5000)
        } else {
            unmuteUnsubRef.current?.()
            unmuteUnsubRef.current = null

            clearTimeout(viewTimerRef.current)
            el.pause(); el.currentTime = 0
            if (watchStartRef.current) {
                const secs = Math.round((Date.now() - watchStartRef.current) / 1000)
                if (secs >= 3) axios.post(`/api/videos/${video.ulid}/view`, { watch_seconds: secs, session_id: null }, { withCredentials: true }).catch(() => {})
                watchStartRef.current = null
            }
        }
    }, [isActive])


    useEffect(() => {
        const handleKey = (e) => {
            const el = videoRef.current
            if (!el) return
            if (e.key === 'ArrowRight') { e.preventDefault(); el.currentTime = Math.min(el.duration, el.currentTime + 5) }
            if (e.key === 'ArrowLeft')  { e.preventDefault(); el.currentTime = Math.max(0, el.currentTime - 5) }
        }
        window.addEventListener('keydown', handleKey)
        return () => window.removeEventListener('keydown', handleKey)
    }, [])

    const handleLike = useCallback(async () => {
        if (!auth?.user) return router.visit('/login');
        const was = liked; setLiked(!was); setLikesCount(c => Math.max(0, c + (was ? -1 : 1)));
        try { const { data } = await axios.post(`/api/videos/${video.ulid}/like`, {}, { withCredentials: true }); setLiked(data.liked); setLikesCount(Number(data.likes_count ?? 0)); }
        catch { setLiked(was); setLikesCount(c => Math.max(0, c + (was ? 1 : -1))); }
    }, [liked, auth, video.id]);

    // Single/double-tap disambiguation: a single tap waits up to 300ms before
    // acting, so a following second tap cancels it and likes instead — this is
    // what stops play/pause and double-tap-like from fighting each other.
    const handleVideoTap = useCallback((e) => {
        if (hold.consumeClick()) return;
        if (mobileSheet) return;
        markInteracted();
        const now = Date.now();
        const dt = now - lastTap.current;
        if (dt > 0 && dt < DOUBLE_TAP_MS) {
            clearTimeout(tapTimerRef.current);
            tapTimerRef.current = null;
            lastTap.current = 0;
            if (!liked) handleLike();
            triggerLikeAnim(e.clientX, e.clientY);
        } else {
            lastTap.current = now;
            tapTimerRef.current = setTimeout(() => {
                tapTimerRef.current = null;
                if (isPhotos) {
                    // Photo posts have no <video>: a tap pauses / resumes the music and shows the matching icon
                    if (photoSound.hasSound) {
                        const nowPaused = photoSound.toggle();
                        setPlaying(!nowPaused);
                        setShowPP(nowPaused);
                    }
                    return;
                }
                const el = videoRef.current;
                if (el?.muted) { el.muted = false; setMuted(false); setWantsSound(true); }
                if (el?.paused) { userPausedRef.current = false; el.play().catch(() => {}); }
                else { userPausedRef.current = true; el?.pause(); }
                setShowPP(true);
            }, DOUBLE_TAP_MS);
        }
    }, [liked, mobileSheet, triggerLikeAnim, handleLike, isPhotos, photoSound]);

    const handleSave = useCallback(async () => {
        if (!auth?.user) return router.visit('/login');
        const was = saved; setSaved(!was); setSavesCount(c => Math.max(0, c + (was ? -1 : 1)));
        showToast(was ? 'Removed from saved' : 'Video Saved', was ? 'error' : 'success')
        try { const { data } = await axios.post(`/api/videos/${video.ulid}/save`, {}, { withCredentials: true }); setSaved(data.saved); if (data.saves_count !== undefined) setSavesCount(Number(data.saves_count)); }
        catch { setSaved(was); setSavesCount(c => Math.max(0, c + (was ? 1 : -1))); }
    }, [saved, auth, video.id]);

    const handleFollow = useCallback(async () => {
        if (!auth?.user) return router.visit('/login');
        if (followed) return; setFollowed(true);
        try { await axios.post(`/api/users/${video.user?.id}/follow`, {}, { withCredentials: true }); }
        catch { setFollowed(false); }
    }, [followed, auth, video.user?.id]);

        const toggleMute = useCallback(() => {
        markInteracted();
        const el = videoRef.current;
        const nowMuted = !(el ? el.muted : muted);
        if (el) el.muted = nowMuted;
        setMuted(nowMuted);
        setWantsSound(!nowMuted);          // every other video follows this choice
    }, [muted]);

    const soundOn = useWantsSound();
    useEffect(() => {
        const el = videoRef.current;
        if (!el || !isActive) return;
        if (el.muted === !soundOn) return;
        el.muted = !soundOn;
        setMuted(!soundOn);
    }, [soundOn, isActive]);

    const showToast = (msg, type = 'success') => {
        setToast({ msg, type })
        setTimeout(() => setToast(null), 2500)
    }

    const openSheet = (sheet) => { setMobileSheet(sheet); };

    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', background: '#000', overflow: 'hidden' }}>

            {showPhotoDl && <PhotoDownloadSheet video={video} onClose={() => setShowPhotoDl(false)} />}
            {mobileSheet === 'share' && (
                <ShareSheet videoUrl={videoUrl} videoTitle={video.title} videoId={video.ulid ?? video.id} signedIn={!!auth?.user} preview={{ thumbnail: video.thumbnail_url_full ?? video.thumbnail_url, title: video.title, owner: video.user }} onShared={(n) => setSharesCount(c => (n != null ? Number(n) : c + 1))} onClose={() => setMobileSheet(null)} onDownload={download} dlState={dlState} dlProgress={dlProgress} />
            )}
            {moreSheetOpen && (
                <MoreSheet
                    onClose={() => setMoreSheetOpen(false)}
                    onReport={() => setReportOpen(true)}
                    videoRef={videoRef}
                    videoUlid={video.ulid}
                    onImmersive={() => setImmersive(true)}
                />
            )}
            {reportOpen && (
                <ReportVideoModal
                    video={video}
                    onClose={() => setReportOpen(false)}
                />
            )}

            {/* VIDEO COLUMN */}
            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000', overflow: 'hidden', minWidth: 0 }}>
                {isPhotos ? <PhotoCarousel photos={video.photo_urls ?? []} onTap={handleVideoTap} /> : (
                                <video ref={videoRef} poster={video.thumbnail_url_full} muted playsInline preload={isActive ? 'auto' : 'none'}
                    onCanPlay={() => setLoading(false)} onWaiting={() => setLoading(true)}
                    onPlaying={() => setLoading(false)}
               onPlay={() => { setPlaying(true); setShowPP(false) }}
                    onPause={() => {
                        const el = videoRef.current
                        if (!el?.ended) {
                            setPlaying(false)
                            if (isActive && !userPausedRef.current) ensurePlaying(el)
                        }
                    }}
                    onStalled={() => { if (isActive) ensurePlaying(videoRef.current) }}
                    {...hold.handlers}
                    onClick={handleVideoTap}
                    onEnded={() => { const el = videoRef.current; if (el) { el.currentTime = 0; el.play().catch(() => {}) } }}
                    onTouchStart={e => { swipeStartRef.current = e.touches[0].clientX }}
                    onTouchEnd={e => {
                        if (swipeStartRef.current == null) return;
                        const dx = e.changedTouches[0].clientX - swipeStartRef.current;
                        swipeStartRef.current = null;
                        if (dx > 90) (video.user?.username && router.visit(`/@${video.user.username}`));
                    }}
                    onLoadedMetadata={e => { setDuration(e.target.duration); setVideoSize({ w: e.target.videoWidth, h: e.target.videoHeight }) }}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', filter: video.enhance ? ENHANCE_CSS : 'none' }}
                />
                )}
                {hold.indicator}
                <TextOverlays overlays={video.text_overlays} videoSize={videoSize} />
                <div className={`vc-ui${immersive ? ' vc-hide' : ''}`} style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.1) 45%, transparent 70%)', pointerEvents: 'none', zIndex: 1 }} />
                <div className={`vc-ui${immersive ? ' vc-hide' : ''}`} style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, transparent 25%)', pointerEvents: 'none', zIndex: 1 }} />

                {/* Top bar */}
                <div className={`vc-ui${immersive ? ' vc-hide' : ''}`} onClick={e => e.stopPropagation()} style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px' }}>
                    <button onClick={showBackBtn ? onBack : () => window.history.back()} style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}>
                        <RiArrowLeftLine size={20} />
                    </button>
                    {video.shared_by && (
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px' }}>
                            {video.shared_by.avatar_url
                                ? <img src={video.shared_by.avatar_url} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                                : <span style={{ width: 32, height: 32, borderRadius: '50%', background: '#333', flexShrink: 0 }} />}
                            <div style={{ minWidth: 0, textShadow: '0 1px 4px rgba(0,0,0,0.7)' }}>
                                <div style={{ color: '#fff', fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{video.shared_by.name}</div>
                                <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11 }}>shared this in chat</div>
                            </div>
                        </div>
                    )}
                    <div className="flex flex-row gap-3">
                        {video.shared_by && onChatSearch ? (
                            <button onClick={(e) => { e.stopPropagation(); onChatSearch() }} aria-label="Search shared videos"
                                style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                                <RiSearchLine size={20} />
                            </button>
                        ) : (
                        <Link
    href="/explore"
    prefetch="mount"
    cacheFor="5m"
    onClick={e => e.stopPropagation()}
    style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}
>
    <RiSearchLine size={20} />
</Link>
                        )}
                        <button onClick={() => setMoreSheetOpen(true)} style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer', alignItems: 'center', justifyContent: 'center', color: '#fff' }} className="lg:hidden flex text-center">
                            <RiMoreLine size={20} />
                        </button>
                    </div>
                </div>

                {loading && !isPhotos && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 5 }}><div style={{ width: 36, height: 36, border: '2px solid rgba(255,255,255,0.2)', borderTopColor: '#FF6B35', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} /></div>}
                {showPP && (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 5 }}>
                        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {playing
                                ? <svg width={22} height={22} fill="white" viewBox="0 0 24 24"><path fillRule="evenodd" d="M6.75 5.25a.75.75 0 01.75-.75H9a.75.75 0 01.75.75v13.5a.75.75 0 01-.75.75H7.5a.75.75 0 01-.75-.75V5.25zm7.5 0A.75.75 0 0115 4.5h1.5a.75.75 0 01.75.75v13.5a.75.75 0 01-.75.75H15a.75.75 0 01-.75-.75V5.25z" clipRule="evenodd" /></svg>
                                : <svg width={22} height={22} fill="white" viewBox="0 0 24 24"><path d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z" /></svg>
                            }
                        </div>
                    </div>
                )}

              <VideoSeekBar videoRef={videoRef} enabled={isActive} onProgress={setProgress} />

                {/* Right actions */}
                <style>{`.vc-ui{transition:opacity .25s ease}.vc-hide{opacity:0!important;pointer-events:none!important}`}</style>
                {immersive && (
        <button onClick={e => { e.stopPropagation(); setImmersive(false) }} aria-label="Show buttons" style={{ position: 'absolute', top: 'calc(14px + env(safe-area-inset-top, 0px))', right: 12, zIndex: 31, width: 36, height: 36, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: 0.6 }}>
          <RiFullscreenExitLine size={18} />
        </button>
      )}
                <div className={`vc-ui${immersive ? ' vc-hide' : ''}`} onClick={e => e.stopPropagation()} style={{ position: 'absolute', right: 10, bottom: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'clamp(8px, 2dvh, 14px)', zIndex: 30 }}>
                    <div style={{ position: 'relative', marginBottom: 0 }}>
                        <button onClick={() => (video.user?.username && router.visit(`/@${video.user.username}`))}><Avatar userId={video.user?.id} user={video.user} src={video.user?.avatar_url} name={video.user?.name} size={44} /></button>
                    </div>
                    <SideBtn btnRef={likeBtnRef} onClick={(e) => { if (!liked) triggerLikeAnim(e.clientX, e.clientY); handleLike() }} label={fmt(likesCount)}>{liked ? <RiHeartFill size={34} color="#EF4444" /> : <RiHeartLine size={34} color="#fff" />}</SideBtn>
                    <SideBtn onClick={() => { if (!auth?.user) return router.visit('/login'); if (window.innerWidth < 768) openSheet('comments'); else setTab('comments'); }} label={fmt(commentsCount)}>
                        <RiChat1Line size={28} color={'#fff'} />
                    </SideBtn>
                    <SideBtn onClick={handleSave} label={fmt(savesCount)}>{saved ? <RiBookmarkFill size={28} color="#FBBF24" /> : <RiBookmarkLine size={28} color="#fff" />}</SideBtn>
                    <SideBtn onClick={() => openSheet('share')} label={sharesCount > 0 ? String(sharesCount) : 'Share'}><RiShareForwardLine size={28} color="#fff" /></SideBtn>
                    <SideBtn onClick={() => setChirpMode('ask')} label="Ask Chirp"><RiChatSmile3Line size={28} color="#fff" /></SideBtn>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <button onClick={toggleMute} style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,0,0,0.5)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {muted ? <RiVolumeMuteLine size={17} color="#fff" /> : <RiVolumeUpLine size={17} color="#fff" />}
                        </button>
                        {duration > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.2 }}>
                                <span style={{ color: '#fff', fontSize: 9, fontWeight: 700, fontFamily: 'monospace', textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>
                                    {(() => { const cur = (progress / 100) * duration; const f = s => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`; return f(cur) })()}
                                </span>
                                <div style={{ width: 14, height: 1, background: 'rgba(255,255,255,0.3)', margin: '1px 0' }} />
                                <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 9, fontFamily: 'monospace', textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>
                                    {(() => { const f = s => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`; return f(duration) })()}
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Bottom info */}
                <div className={`lg:w-[50%] vc-ui${immersive ? ' vc-hide' : ''}`} onClick={e => e.stopPropagation()} style={{ position: 'absolute', bottom: 36, left: 12, right: 68, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <button
                        onClick={() => setChirpMode('style')}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 14px', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.25)', borderRadius: 999, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', width: 'fit-content' }}>
                        <RiSparkling2Line size={13} color="#FF6B35" />
                        Style
                    </button>
                    {!isOwner && (
                        <button onClick={handleFollow} style={{ display: 'block', marginBottom: 4, padding: '5px 14px', background: 'transparent', border: '1px solid #FF6B35', borderRadius: 999, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', width: 'fit-content' }}>
                            {followed ? 'Following' : 'Follow'}
                        </button>
                    )}
        <button onClick={() => (video.user?.username && router.visit(`/@${video.user.username}`))} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: 'fit-content' }}>
                        <span style={{ color: '#fff', fontWeight: 700, fontSize: 14, textShadow: '0 1px 4px rgba(0,0,0,0.7)' }}>{video.user?.name}</span>
                        <VerifiedBadge type={video.user?.verification_type} size={18} />
                    </button>
                    {video.created_at && (
                        <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, textShadow: '0 1px 4px rgba(0,0,0,0.7)' }}>{postedDate(video.created_at)}</span>
                    )}
                    {video.title && <p style={{ color: '#fff', fontSize: 13, fontWeight: 600, margin: 0, lineHeight: 1.35, textShadow: '0 1px 4px rgba(0,0,0,0.7)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{video.title}</p>}
                    {video.description && <ExpandableDescription text={video.description} />}
                    {video.is_featured && (
<span title="Picked by the Flockr team" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, alignSelf: 'flex-start', width: 'fit-content', flexShrink: 0, padding: '2px 9px 2px 7px', margin: '4px 0 2px', borderRadius: 999, background: 'linear-gradient(135deg, rgba(255,107,53,0.95), rgba(245,185,59,0.95))', color: '#fff', fontSize: 11, fontWeight: 800, letterSpacing: '0.02em', lineHeight: 1.4, boxShadow: '0 2px 10px rgba(255,107,53,0.35)' }}>
              <RiStarFill size={11} style={{ display: 'block' }} /> Featured
            </span>
          )}
                    <SoundMarquee sound={video.sound_credit} username={video.user?.username} href={soundHref(video)} />
                    {video.hashtags?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{video.hashtags.slice(0, 5).map((tag, i) => (
                        <Link key={i} href={`/explore?q=${encodeURIComponent(tag.replace(/^#/, ''))}`}
                            onClick={e => e.stopPropagation()}
                            prefetch="hover"
                            style={{ color: '#FF6B35', fontSize: 13, fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.7)', textDecoration: 'none' }}>
                            {tag.startsWith('#') ? tag : `#${tag}`}
                        </Link>
                    ))}</div>}
                    {video.user?.location && <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}><RiMapPinLine size={11} color="rgba(255,255,255,0.55)" /><span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11 }}>{video.user.location}</span></div>}
                    {hasProducts && <button onClick={() => window.innerWidth < 768 ? openSheet('products') : setTab('products')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,107,53,0.18)', border: '1px solid rgba(255,107,53,0.45)', borderRadius: 999, padding: '6px 13px', backdropFilter: 'blur(8px)', cursor: 'pointer', width: 'fit-content', marginTop: 2 }}><RiShoppingBag2Line size={13} color="#FF6B35" /><span style={{ color: '#FF6B35', fontSize: 12, fontWeight: 700 }}>{video.products.length} Product{video.products.length > 1 ? 's' : ''} · Tap to shop</span></button>}
                </div>
            </div>

            {/* DESKTOP RIGHT PANEL */}
            <div style={{ display: 'none', flexDirection: 'column', width: 340, flexShrink: 0, background: 'rgba(16,16,16,0.98)', borderLeft: '1px solid rgba(255,255,255,0.08)', height: '100%', overflowY: 'auto' }} className="video-show-panel">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
                    <button onClick={() => (video.user?.username && router.visit(`/@${video.user.username}`))}><Avatar userId={video.user?.id} user={video.user} src={video.user?.avatar_url} name={video.user?.name} size={44} /></button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <button onClick={() => (video.user?.username && router.visit(`/@${video.user.username}`))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#fff', fontWeight: 700, fontSize: 14, padding: 0 }} className='truncate' title={video.user?.name ?? video.user?.username}>{video.user?.name ?? video.user?.username}</button>
                            <VerifiedBadge type={video.user?.verification_type} size={18} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                            <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, margin: 0 }}>{video.user?.username ? `@${video.user.username}` : 'Deleted user'}</p>
                            {video.created_at && (
                                <>
                                    <span style={{ color: 'rgba(255,255,255,0.25)', fontSize: 12 }}>·</span>
                                    <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, margin: 0 }}>{postedDate(video.created_at)}</p>
                                </>
                            )}
                        </div>
                    </div>
                    {!isOwner && <button onClick={auth?.user ? handleFollow : () => router.visit('/login')} style={{ padding: '7px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', flexShrink: 0, border: 'none', background: followed ? 'rgba(255,255,255,0.08)' : '#FF6B35', color: followed ? 'rgba(255,255,255,0.5)' : '#fff' }}>{followed ? 'Following' : 'Follow'}</button>}
                    <button onClick={() => setMoreSheetOpen(true)} style={{ width: 34, height: 34, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                        <RiMoreLine size={16} color="rgba(255,255,255,0.5)" />
                    </button>
                </div>
                {(video.title || video.description) && (
                    <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
                        {video.title && <p style={{ color: '#fff', fontWeight: 600, fontSize: 14, margin: '0 0 4px' }}>{video.title}</p>}
                        {video.description && (
                            <DescriptionPanel text={video.description} />
                        )}
                        {video.hashtags?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>{video.hashtags.map((tag, i) => (
                            <Link key={i} href={`/explore?q=${encodeURIComponent(tag.replace(/^#/, ''))}`}
                                onClick={e => e.stopPropagation()}
                                prefetch="hover"
                                style={{ color: '#FF6B35', fontSize: 13, fontWeight: 600, textShadow: '0 1px 3px rgba(0,0,0,0.7)', textDecoration: 'none' }}>
                                {tag.startsWith('#') ? tag : `#${tag}`}
                            </Link>
                        ))}</div>}
                        <SoundMarquee sound={video.sound_credit} username={video.user?.username} href={soundHref(video)} style={{ marginTop: 10, maxWidth: '100%' }} />
                        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                            <button onClick={() => openSheet('share')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 999, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                                <RiShareForwardLine size={14} /> Share
                            </button>
                            <button onClick={download} disabled={dlState !== 'idle' && dlState !== 'error'}
                                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: dlState === 'done' ? 'rgba(16,185,129,0.12)' : dlState === 'error' ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 999, color: dlState === 'done' ? '#10B981' : dlState === 'error' ? '#EF4444' : '#fff', fontSize: 12, fontWeight: 600, cursor: (dlState === 'preparing' || dlState === 'processing') ? 'default' : 'pointer', opacity: (dlState === 'preparing' || dlState === 'processing') ? 0.5 : 1 }}>
                                {(dlState === 'preparing' || dlState === 'processing') ? <RiLoader4Line size={14} style={{ animation: 'spin 0.8s linear infinite' }} /> : <RiDownload2Line size={14} />}
                                {{ idle: 'Download', preparing: 'Preparing…', processing: dlProgress != null ? `Processing ${dlProgress}%` : 'Processing…', done: '✓ Saved!', error: 'Retry' }[dlState]}
                            </button>
                        </div>
                    </div>
                )}
                <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)', flexShrink: 0 }}>
                    {[{ key: 'comments', label: `Comments (${fmt(commentsCount)})` }, ...(hasProducts ? [{ key: 'products', label: `Shop (${video.products.length})` }] : [])].map(t => (
                        <button key={t.key} onClick={() => setTab(t.key)} style={{ flex: 1, padding: '12px 8px', background: 'none', border: 'none', cursor: 'pointer', color: tab === t.key ? '#fff' : 'rgba(255,255,255,0.35)', fontSize: 12, fontWeight: tab === t.key ? 700 : 400, borderBottom: tab === t.key ? '2px solid #FF6B35' : '2px solid transparent', transition: 'all 0.15s', whiteSpace: 'nowrap' }}>{t.label}</button>
                    ))}
                </div>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                    {tab === 'products' && hasProducts && <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>{video.products.map(p => <ProductRow key={p.id} product={p} />)}</div>}
                    {tab === 'comments' && (
                        <CommentSheet
                            videoId={video.ulid}
                            videoOwnerId={video.user_id}
                            onClose={() => setTab('products')}
                            onCountChange={(delta) => setCommentsCount(c => Math.max(0, c + delta))}
                        />
                    )}
                </div>
            </div>

            {/* Mobile bottom sheets */}
            {mobileSheet && mobileSheet !== 'share' && (
                <>
                    <div onClick={() => setMobileSheet(null)} style={{ position: 'fixed', inset: 0, zIndex: 49, background: 'rgba(0,0,0,0.4)' }} />
                    <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: mobileSheet === 'comments' ? '55%' : 'auto', maxHeight: '60%', background: 'rgba(16,16,16,0.98)', backdropFilter: 'blur(24px)', borderRadius: '20px 20px 0 0', borderTop: '1px solid rgba(255,255,255,0.08)', zIndex: 50, display: 'flex', flexDirection: 'column', animation: 'slideUp 0.28s cubic-bezier(0.32,0.72,0,1)' }}>
                        <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 2px' }}><div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)' }} /></div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 16px 10px' }}>
                            <span style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>{mobileSheet === 'comments' ? `Comments (${fmt(commentsCount)})` : `Products (${video.products?.length})`}</span>
                            <button onClick={() => setMobileSheet(null)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', cursor: 'pointer', color: '#fff', width: 30, height: 30, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RiCloseLine size={18} /></button>
                        </div>
                        {mobileSheet === 'products' && <div style={{ flex: 1, overflowY: 'auto', padding: '0 16px 28px', display: 'flex', flexDirection: 'column', gap: 12 }}>{video.products?.map(p => <ProductRow key={p.id} product={p} />)}</div>}
                        {mobileSheet === 'comments' && (
                            <CommentSheet
                                videoId={video.ulid}
                                videoOwnerId={video.user_id}
                                onClose={() => setTab('products')}
                                onCountChange={(delta) => setCommentsCount(c => Math.max(0, c + delta))}
                            />
                        )}
                    </div>
                </>
            )}

                        <LikeAnimationOverlay bursts={likeBursts} />
            {chirpMode && <ChirpAnalysisSheet video={video} mode={chirpMode} onClose={() => setChirpMode(null)} />}

            {toast && (
                <div style={{ position: 'fixed', bottom: 100, left: '50%', transform: 'translateX(-50%)', zIndex: 60, pointerEvents: 'none' }}>
                    <Toast toast={toast ? { message: toast.msg, type: toast.type } : null} onDismiss={() => setToast(null)} />
                </div>
            )}
        </div>
    );
}

// Small inline icon components to avoid importing more than needed for the mute button.
function RiVolumeMuteIcon() {
    const { RiVolumeMuteLine } = require('react-icons/ri');
    return <RiVolumeMuteLine size={17} color="#fff" />;
}
function RiVolumeUpIcon() {
    const { RiVolumeUpLine } = require('react-icons/ri');
    return <RiVolumeUpLine size={17} color="#fff" />;
}

// ─────────────────────────────────────────────────────────────────────────────
// VideoShow — scroll container
// ─────────────────────────────────────────────────────────────────────────────
export default function VideoShow({ video, isLiked, isSaved, isFollowing, initialSellerVideos = [], initialBefore = [], playlist = null }) {
    const mainIdx = initialBefore.length;
    const [sellerVideos,  setSellerVideos]  = useState(initialSellerVideos);
    const [sellerCursor,  setSellerCursor]  = useState(initialSellerVideos.length);
    // Opened from Saved / Liked / Viewed: the whole list is already here, so don't append the creator's videos
    const [sellerHasMore, setSellerHasMore] = useState(!playlist);
    const [loadingMore,   setLoadingMore]   = useState(false);
    const [activeIdx,     setActiveIdx]     = useState(initialBefore.length);
    const sentinelRef = useRef(null);
    const slideRefs   = useRef([]);
    const scrollerRef = useRef(null);
    const [chatSearchOpen, setChatSearchOpen] = useState(false);
    const [chatQ, setChatQ] = useState('');
    const [endHint, setEndHint] = useState(false);
    const touchY = useRef(null);
    const isChatList = playlist === 'chat';

    const mainVideo = { ...video, is_liked: isLiked, is_saved: isSaved, is_following: isFollowing };
    const allVideos = [...initialBefore, mainVideo, ...sellerVideos];

    // Started in the middle of a list (e.g. a video shared in a chat): open on that video; older ones are one swipe up.
    useLayoutEffect(() => {
        if (!mainIdx) return;
        const el = slideRefs.current[mainIdx];
        if (el && scrollerRef.current) scrollerRef.current.scrollTop = el.offsetTop;
    }, []);

    useEffect(() => {
        const observers = [];
        slideRefs.current.forEach((el, i) => {
            if (!el) return;
            const obs = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setActiveIdx(i); }, { threshold: 0.6 });
            obs.observe(el);
            observers.push(obs);
        });
        return () => observers.forEach(o => o.disconnect());
    }, [allVideos.length]);

    // Chat playlist: when you try to go past the last shared video, say so (the video stays on screen)
    const flashEnd = useCallback(() => { setEndHint(true); clearTimeout(flashEnd.t); flashEnd.t = setTimeout(() => setEndHint(false), 2200); }, []);
    const atLast = activeIdx >= allVideos.length - 1;
    const chatMatches = allVideos.map((v, i) => ({ v, i })).filter(({ v }) => {
        const q = chatQ.trim().toLowerCase(); if (!q) return true;
        return [v.title, v.user?.name, v.user?.username, v.shared_by?.name].some(x => String(x || '').toLowerCase().includes(q));
    });

    const loadMore = useCallback(async () => {
        if (loadingMore || !sellerHasMore) return;
        setLoadingMore(true);
        try {
            const { data } = await axios.get('/api/feed', { params: { type: 'seller', seller_id: video.user_id, exclude_ulid: video.ulid, cursor: sellerCursor, limit: 10 }, withCredentials: true });
            const incoming = data.data ?? [];
            setSellerVideos(prev => { const seen = new Set(prev.map(v => v.ulid)); return [...prev, ...incoming.filter(v => !seen.has(v.ulid))]; });
            setSellerCursor(c => c + incoming.length);
            setSellerHasMore(data.has_more ?? false);
        } catch {} finally { setLoadingMore(false); }
    }, [loadingMore, sellerHasMore, sellerCursor, video.user_id, video.ulid]);

    useEffect(() => { if (activeIdx >= allVideos.length - 2 && sellerHasMore && !loadingMore) loadMore(); }, [activeIdx, allVideos.length]);

    useEffect(() => {
        if (!sentinelRef.current) return;
        const obs = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) loadMore(); }, { threshold: 0.1 });
        obs.observe(sentinelRef.current);
        return () => obs.disconnect();
    }, [loadMore]);

    return (
        <>
            <Head title={video.title || `${video.user?.name} on Flockr`} />
            <div ref={scrollerRef}
                onWheel={isChatList ? (e) => { if (atLast && e.deltaY > 12) flashEnd(); } : undefined}
                onTouchStart={isChatList ? (e) => { touchY.current = e.touches[0].clientY; } : undefined}
                onTouchEnd={isChatList ? (e) => { const y0 = touchY.current; touchY.current = null; if (y0 != null && atLast && y0 - e.changedTouches[0].clientY > 40) flashEnd(); } : undefined}
                style={{ width: '100%', height: '100dvh', overflowY: 'scroll', scrollSnapType: 'y mandatory', scrollbarWidth: 'none', msOverflowStyle: 'none', background: '#000' }}>
                {allVideos.map((v, i) => (
                    <div key={v.ulid} ref={el => slideRefs.current[i] = el} style={{ width: '100%', height: '100dvh', scrollSnapAlign: 'start', scrollSnapStop: 'always', overflow: 'hidden', position: 'relative' }}>
                        <VideoSlide video={v} isActive={activeIdx === i} showBackBtn={i !== mainIdx} onBack={() => window.history.back()} onChatSearch={isChatList ? () => { setChatQ(''); setChatSearchOpen(true); } : undefined} />
                    </div>
                ))}
                {loadingMore && (
                    <div style={{ width: '100%', padding: '40px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, scrollSnapAlign: 'start' }}>
                        <div style={{ width: 36, height: 36, border: '2px solid rgba(255,255,255,0.15)', borderTopColor: '#FF6B35', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                        <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, margin: 0 }}>Loading more videos…</p>
                    </div>
                )}
                <div ref={sentinelRef} style={{ height: 1 }} />
            </div>

            {isChatList && endHint && (
                <div style={{ position: 'fixed', left: '50%', bottom: 'calc(env(safe-area-inset-bottom) + 90px)', transform: 'translateX(-50%)', zIndex: 60, padding: '10px 20px', borderRadius: 999, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', fontSize: 13, fontWeight: 700, pointerEvents: 'none', animation: 'slideUp .25s ease' }}>
                    No more results
                </div>
            )}

            {isChatList && chatSearchOpen && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: '#0b0b0b', color: '#fff', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 'max(12px, env(safe-area-inset-top)) 12px 10px' }}>
                        <button onClick={() => setChatSearchOpen(false)} aria-label="Back" style={{ width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}><RiArrowLeftLine size={22} /></button>
                        <input autoFocus value={chatQ} onChange={e => setChatQ(e.target.value)} placeholder="Search videos shared in this chat" style={{ flex: 1, height: 42, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.1)', color: '#fff', padding: '0 16px', fontSize: 16, outline: 'none' }} />
                    </div>
                    <div style={{ flex: 1, overflowY: 'auto', padding: '4px 10px' }}>
                        {chatMatches.length === 0 && <p style={{ textAlign: 'center', opacity: 0.6, fontSize: 13, padding: 24 }}>No more results</p>}
                        {chatMatches.map(({ v, i }) => (
                            <button key={v.ulid} onClick={() => { setChatSearchOpen(false); slideRefs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: 8, border: 'none', background: 'transparent', color: '#fff', textAlign: 'left', cursor: 'pointer', borderRadius: 12 }}>
                                {v.thumbnail_url_full ? <img src={v.thumbnail_url_full} alt="" style={{ width: 54, height: 72, borderRadius: 10, objectFit: 'cover' }} /> : <span style={{ width: 54, height: 72, borderRadius: 10, background: '#222' }} />}
                                <span style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ display: 'block', fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.title || 'Untitled video'}</span>
                                    <span style={{ display: 'block', fontSize: 12, opacity: 0.6 }}>@{v.user?.username}{v.shared_by ? ` · shared by ${v.shared_by.name}` : ''}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <style>{`
                @media (min-width: 768px) { .video-show-panel { display: flex !important; } }
                ::-webkit-scrollbar { display: none; }
                @keyframes spin { to { transform: rotate(360deg); } }
                @keyframes slideUp { from{transform:translateY(100%)} to{transform:translateY(0)} }
            `}</style>
        </>
    );
}
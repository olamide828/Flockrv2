import { Head, router, usePage } from '@inertiajs/react'
import HashtagInput from '@/Components/HashtagInput'
import useMentionPicker from '@/Components/Common/useMentionPicker'
import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
    RiAddLine, RiArrowLeftLine, RiArrowRightLine, RiCheckLine, RiHashtag, RiMagicLine, RiMusic2Fill,
    RiPriceTag3Line, RiShoppingBag3Line, RiUploadCloud2Line, RiVolumeMuteLine, RiVolumeUpLine,
    RiImageLine,
} from 'react-icons/ri'
import CameraScreen from '../../Components/Upload/CameraScreen'
import PhotoCarousel from '../../Components/Video/PhotoCarousel'
import { composePhotoFile, composeVideoCover } from '../../lib/photoCompose'
import OverlayLayer from '../../Components/Upload/OverlayLayer'
import PreviewVideo from '../../Components/Upload/PreviewVideo'
import ProductSheet from '../../Components/Upload/ProductSheet'
import SoundSheet from '../../Components/Upload/SoundSheet'
import SoundMarquee from '../../Components/Video/SoundMarquee'
import TextEditor from '../../Components/Upload/TextEditor'
import { CHint, KEYFRAMES, S, SCard, Spinner } from '../../Components/Upload/ui'
import ConfirmModal from '@/Components/Community/ConfirmModal'
import { ENHANCE_CSS, PHOTO_SECONDS, fmtTime, photoToVideoFile, probeVideo, putToUrl } from '../../lib/media'
import { ensureTextFonts, renderOverlayBlob } from '../../lib/textOverlays'

const GALLERY_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo']

export default function Upload({ products: initialProducts = [] }) {
    const authUser = usePage().props?.auth?.user
    const isAdmin = authUser?.role === 'admin'
    const isSeller = authUser?.role === 'seller' || isAdmin
    const [kind, setKind] = useState('entertainment')   // entertainment | haul | review (sellers tagging a product become 'shopping' automatically)
    // 'camera' → 'edit' (preview, text, sound) → 'details' (then Post)
    const [stage, setStage] = useState('camera')

    // Products (local copy so a newly created one can be added and tagged)
    const [products, setProducts] = useState(initialProducts)
    const [taggedIds, setTaggedIds] = useState([])
    const [productSearch, setProductSearch] = useState('')
    const [productSheet, setProductSheet] = useState(false)
    const [toast, setToast] = useState(null)

    // Video
    const [videoFile, setVideoFile] = useState(null)
    const [videoUrl, setVideoUrl] = useState(null)
    const [videoDuration, setVideoDuration] = useState(null)
    const [videoDims, setVideoDims] = useState(null)       // { width, height } as the browser decodes it
    const [hasOwnAudio, setHasOwnAudio] = useState(true)
    const [muted, setMuted] = useState(false)
    const [originalVolume, setOriginalVolume] = useState(1)
    const [preparing, setPreparing] = useState(false)
    const [previewState, setPreviewState] = useState('loading')

    // Text overlays
    const [videoOverlays, setVideoOverlays] = useState([])
    // Photo posts: up to 30 photos, each with its own text
    const [photos, setPhotos] = useState([])                 // [{ id, file, url }]
    const [photoIdx, setPhotoIdx] = useState(0)
    const [photoTarget, setPhotoTarget] = useState(null)     // asks the pager to jump to a photo
    const [photoOverlays, setPhotoOverlays] = useState({})   // photo id -> overlays
    const photoMode = photos.length > 0
    const photoModeRef = useRef(false)
    const photoIdRef = useRef(null)
    photoModeRef.current = photoMode
    photoIdRef.current = photos[photoIdx]?.id ?? null
    const overlays = photoMode ? (photoOverlays[photos[photoIdx]?.id] ?? []) : videoOverlays
    const setOverlays = useCallback(u => {
        if (photoModeRef.current) {
            const id = photoIdRef.current
            setPhotoOverlays(m => ({ ...m, [id]: typeof u === 'function' ? u(m[id] ?? []) : u }))
        } else setVideoOverlays(u)
    }, [])
    const [editor, setEditor] = useState(null)             // { initial } while the text editor is open
    const [textDefaults, setTextDefaults] = useState(null)
    const [gesturing, setGesturing] = useState(false)

    // Sound
    const [sound, setSound] = useState(null)               // { sound, start, end, musicVolume }
    const preSound = useRef(null)                          // sound chosen on a sound page ("Use this sound"), kept across retakes
    const [soundSheet, setSoundSheet] = useState(false)
    const [allowReuse, setAllowReuse] = useState(true)
    const [rights, setRights] = useState(false)
    const [posterUrl, setPosterUrl] = useState(null)     // freeze-frame shown instantly while the recording loads
    // "Enhance" look: on by default, remembered per device
    const [enhance, setEnhance] = useState(() => { try { return localStorage.getItem('flockr.enhance') !== '0' } catch { return true } })
    const toggleEnhance = () => setEnhance(v => { const n = !v; try { localStorage.setItem('flockr.enhance', n ? '1' : '0') } catch { /* optional */ } return n })

    // Details
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const descRef = useRef(null)
    const mp = useMentionPicker(description, setDescription, descRef)
    const [hashtags, setHashtags] = useState('')

    // Upload
    const [uploading, setUploading] = useState(false)
    const [uploadLabel, setUploadLabel] = useState('')
    const [progress, setProgress] = useState(0)
    const [errors, setErrors] = useState({})
    const [done, setDone] = useState(false)

    const fileInputRef = useRef(null)
    const nativeInputRef = useRef(null)
    const frameRef = useRef(null)
    const videoRef = useRef(null)
    const musicRef = useRef(null)
    const [confirmDiscard, setConfirmDiscard] = useState(false)
    const frameSize = useRef({ w: 390, h: 844 })
    const urlRef = useRef(null)

    const hasProducts = products.length > 0

    useEffect(() => { ensureTextFonts() }, [])

    useEffect(() => {
        if (!toast) return undefined
        const t = setTimeout(() => setToast(null), 2800)
        return () => clearTimeout(t)
    }, [toast])

    useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current) }, [])

    // The editor frame size is saved with every overlay so text lands where the creator put it
    useEffect(() => {
        const el = frameRef.current
        if (stage !== 'edit' || !el) return undefined
        const update = () => {
            const r = el.getBoundingClientRect()
            if (r.width && r.height) frameSize.current = { w: r.width, h: r.height }
        }
        update()
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
        ro?.observe(el)
        window.addEventListener('resize', update)
        return () => { ro?.disconnect(); window.removeEventListener('resize', update) }
    }, [stage])

    // ── Music plays while you record, from the part of the sound you picked ─────────
    const recordMusicStart = () => {
        const a = musicRef.current
        if (!a || !sound) return
        a.src = sound.sound.url
        a.volume = sound.musicVolume
        try { a.currentTime = sound.start || 0 } catch { /* not seekable yet */ }
        a.ontimeupdate = () => { if (sound.end && a.currentTime >= sound.end) a.pause() }
        a.play().catch(() => {})
    }
    const recordMusicStop = () => {
        const a = musicRef.current
        if (!a) return
        a.ontimeupdate = null
        a.pause()
    }

    // ── Music preview follows the video (play, pause, loop) ────────────────────
    useEffect(() => {
        const a = musicRef.current
        const v = videoRef.current
        if (!a || !v || stage !== 'edit' || !sound) { a?.pause(); return undefined }
        a.src = sound.sound.url
        a.volume = sound.musicVolume
        const align = () => { try { a.currentTime = sound.start + (v.currentTime || 0) } catch { /* not seekable yet */ } }
        const onPlay = () => { align(); a.play().catch(() => {}) }
        const onPause = () => a.pause()
        const onSeek = () => align()
        let last = 0
        const endT = sound.end ?? Infinity
        const onTime = () => {
            if (v.currentTime < last - 0.3) { align(); if (!v.paused) a.play().catch(() => {}) }   // video looped: music restarts too
            last = v.currentTime
            if (a.currentTime >= endT && !a.paused) a.pause()                                       // chosen part of the sound is over
        }
        v.addEventListener('play', onPlay)
        v.addEventListener('playing', onPlay)
        v.addEventListener('pause', onPause)
        v.addEventListener('seeked', onSeek)
        v.addEventListener('timeupdate', onTime)
        if (!v.paused) onPlay()
        return () => {
            v.removeEventListener('play', onPlay)
            v.removeEventListener('playing', onPlay)
            v.removeEventListener('pause', onPause)
            v.removeEventListener('seeked', onSeek)
            v.removeEventListener('timeupdate', onTime)
            a.pause()
        }
    }, [sound, stage, videoUrl, previewState])

    // Photo posts: the sound simply loops from the part you picked
    useEffect(() => {
        const a = musicRef.current
        if (!a || !photoMode || stage !== 'edit' || !sound) return undefined
        a.loop = false
        a.src = sound.sound.url
        a.volume = sound.musicVolume
        const restart = () => { try { a.currentTime = sound.start || 0 } catch { /* not seekable yet */ } }
        const onMeta = () => { restart(); a.play().catch(() => {}) }   // seeking before metadata is ignored, so wait for it
        const onTime = () => { if (sound.end && a.currentTime >= sound.end) restart() }
        const onEnded = () => { restart(); a.play().catch(() => {}) }
        a.addEventListener('loadedmetadata', onMeta, { once: true })
        a.addEventListener('timeupdate', onTime)
        a.addEventListener('ended', onEnded)
        a.load()
        a.play().catch(() => {})
        // if the browser blocked autoplay, the next touch starts it
        const unlock = () => { if (a.paused) a.play().catch(() => {}) }
        window.addEventListener('pointerdown', unlock, { once: true })
        return () => {
            window.removeEventListener('pointerdown', unlock)
            a.removeEventListener('loadedmetadata', onMeta)
            a.removeEventListener('timeupdate', onTime)
            a.removeEventListener('ended', onEnded)
            a.pause()
        }
    }, [sound, stage, photoMode])

    // Arrived from a sound page: /seller/upload?sound=ID
    useEffect(() => {
        const id = new URLSearchParams(window.location.search).get('sound')
        if (!id) return
        axios.get(`/api/sounds/${id}`)
            .then(({ data }) => {
                if (!data?.sound) return
                const sel = { sound: data.sound, start: 0, musicVolume: 0.7 }
                preSound.current = sel
                setSound(sel)
            })
            .catch(() => {})
    }, [])

    // ── Video in / out ────────────────────────────────────────────────────────
    const setVideo = useCallback((file, secs, { silent = false, dims = null, poster = null } = {}) => {
        if (urlRef.current) URL.revokeObjectURL(urlRef.current)
        const url = URL.createObjectURL(file)
        urlRef.current = url
        setPosterUrl(poster)
        setVideoUrl(url)
        setVideoFile(file)
        setVideoDuration(secs)
        setVideoDims(dims)
        setHasOwnAudio(!silent)
        setMuted(silent)
        setOriginalVolume(1)
        setOverlays([])
        setPhotos([]); setPhotoOverlays({})
        setErrors({})
        setPreviewState('loading')
        setStage('edit')
    }, [])

    // Photos always become a photo post (swipeable, up to 30), previewed and edited like a video
    const addPhotos = useCallback((fileList) => {
        const imgs = Array.from(fileList ?? []).filter(f => f.type.startsWith('image/'))
        if (!imgs.length) return
        setPhotos(prev => {
            const room = 30 - prev.length
            if (imgs.length > room) setToast('You can add up to 30 photos per post.')
            const next = imgs.slice(0, Math.max(0, room)).map(f => ({ id: Math.random().toString(36).slice(2), file: f, url: URL.createObjectURL(f) }))
            return [...prev, ...next]
        })
        setVideoUrl(null); setVideoFile(null)
        setVideoDuration(15); setVideoDims(null)
        setHasOwnAudio(false); setMuted(false); setOriginalVolume(1)
        setErrors({})
        setStage('edit')
    }, [])

    const removePhoto = (id) => {
        setPhotos(prev => {
            const i = prev.findIndex(p => p.id === id)
            const next = prev.filter(p => p.id !== id)
            if (i >= 0) { try { URL.revokeObjectURL(prev[i].url) } catch {} }
            if (!next.length) { setStage('camera'); setSound(preSound.current) }
            setPhotoIdx(x => Math.min(x, Math.max(0, next.length - 1)))
            return next
        })
        setPhotoOverlays(m => { const c = { ...m }; delete c[id]; return c })
    }

    const handleFiles = useCallback(async (files) => {
        const list = Array.from(files ?? [])
        if (!list.length) return
        if (list.some(f => f.type.startsWith('image/'))) { addPhotos(list); return }
        await handleFile(list[0])
    }, [addPhotos])   // eslint-disable-line react-hooks/exhaustive-deps

    const handleFile = useCallback(async (file, { silent = false } = {}) => {
        if (!file) return
        if (file.type.startsWith('image/')) { addPhotos([file]); return }
        const type = file.type || ''
        if (type && !GALLERY_VIDEO_TYPES.includes(type) && !type.startsWith('video/')) { setToast('Use an MP4, WebM, MOV or AVI video.'); return }
        if (file.size > 512 * 1024 * 1024) { setToast('Max video size is 512MB.'); return }
        const url = URL.createObjectURL(file)
        const meta = await probeVideo(url)
        URL.revokeObjectURL(url)
        // meta === null means this browser can't decode it. We still let it through: the server can.
        setVideo(file, meta?.duration ?? null, { silent, dims: meta?.width ? { width: meta.width, height: meta.height } : null })
    }, [setVideo, addPhotos])

    const openNative = (mode) => {
        const el = nativeInputRef.current
        if (!el) return
        el.setAttribute('accept', mode === 'photo' ? 'image/*' : 'video/*')
        el.setAttribute('capture', 'environment')
        el.click()
    }

    const discardVideo = () => {
        if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null }
        setVideoUrl(null); setVideoFile(null); setVideoDuration(null); setVideoDims(null); setPosterUrl(null)
        setVideoOverlays([]); setSound(preSound.current)
        photos.forEach(p => { try { URL.revokeObjectURL(p.url) } catch {} })
        setPhotos([]); setPhotoOverlays({}); setPhotoIdx(0)
    }

    const closeUploader = () => {
        if (window.history.length > 1) window.history.back()
        else router.visit('/seller/dashboard')
    }

    // ── Text ──────────────────────────────────────────────────────────────────
    const updateOverlay = useCallback((id, patch) => setOverlays(prev => prev.map(o => (o.id === id ? { ...o, ...patch } : o))), [])
    const removeOverlay = useCallback((id) => setOverlays(prev => prev.filter(o => o.id !== id)), [])
    const overlaysRef = useRef(overlays)
    overlaysRef.current = overlays
    const editOverlay = useCallback((id) => setEditor({ initial: overlaysRef.current.find(o => o.id === id) || null }), [])

    const finishText = (o, defaults) => {
        const initial = editor?.initial
        setEditor(null)
        if (!o) {
            if (initial) removeOverlay(initial.id)     // emptied an existing text = delete it
            return
        }
        if (defaults) setTextDefaults(defaults)
        setOverlays(prev => (initial ? prev.map(x => (x.id === initial.id ? o : x)) : [...prev, o]))
    }

    // ── Products ──────────────────────────────────────────────────────────────
    const toggleProduct = (id) => setTaggedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))
    const filteredProducts = products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase()))

    const handleProductCreated = (p, warning) => {
        setProducts(prev => [p, ...prev])
        setTaggedIds(prev => [...prev, p.id])
        setProductSheet(false)
        setToast(warning || 'Product created and tagged ✓')
    }

    // ── Navigation ────────────────────────────────────────────────────────────
    const editBack = () => {
        if (overlays.length > 0 || sound) { setConfirmDiscard(true); return }
        discardVideo()
        setStage('camera')
    }

    const applySound = (sel, origVol) => {
        setSound(sel)
        setOriginalVolume(origVol)
        setSoundSheet(false)
    }

    // ── Upload ────────────────────────────────────────────────────────────────
    const handlePhotoUpload = async () => {
        if (!title.trim()) { setErrors({ title: 'Please add a title' }); return }
        if (!rights) { setErrors({ rights: 'Please confirm you have the rights to these photos.' }); return }
        setUploading(true); setErrors({}); setProgress(0); setUploadLabel('Preparing photos…')
        try {
            const frame = frameSize.current
            // Photos go up in batches of 8: one big request makes PHP drop everything past its file limit (20 by default)
            const files = []
            for (const p of photos) files.push(await composePhotoFile(p.file, photoOverlays[p.id] ?? [], frame))
            const BATCH = 8
            const staged = []
            for (let i = 0; i < files.length; i += BATCH) {
                const part = files.slice(i, i + BATCH)
                const sf = new FormData()
                part.forEach(f => sf.append('photos[]', f))
                setUploadLabel(`Uploading photos ${Math.min(i + BATCH, files.length)}/${files.length}…`)
                const { data: st } = await axios.post('/api/videos/photos/stage', sf, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                    onUploadProgress: e => { if (e.total) setProgress(Math.round(((i + (e.loaded / e.total) * part.length) / files.length) * 100)) },
                })
                if (!st?.paths || st.paths.length !== part.length) throw new Error('Some photos did not upload. Please try again.')
                staged.push(...st.paths)
            }
            const fd = new FormData()
            staged.forEach(sp => fd.append('staged[]', sp))
            fd.append('title', title.trim())
            fd.append('description', description.trim())
            fd.append('hashtags', hashtags.trim())
            fd.append('kind', kind)
            fd.append('product_ids', JSON.stringify(taggedIds))
            fd.append('allow_sound_reuse', allowReuse ? '1' : '0')
            fd.append('rights', rights ? '1' : '0')
            if (sound) {
                fd.append('sound_id', String(sound.sound.id))
                fd.append('sound_start', String(Math.round(sound.start)))
                if (sound.end) fd.append('sound_end', String(Math.round(sound.end * 10) / 10))
                fd.append('music_volume', String(sound.musicVolume))
            }
            setUploadLabel('Publishing…')
            await axios.post('/api/videos/photos', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
            setDone(true)
            setTimeout(() => router.visit('/'), 1800)
        } catch (err) {
            const d = err.response?.data
            setErrors(d?.errors ?? { _general: d?.message ?? err.message ?? 'Upload failed.' })
        } finally {
            setUploading(false); setUploadLabel('')
        }
    }

    const handleUpload = async () => {
        if (photoMode) return handlePhotoUpload()
        if (!videoFile) { setErrors({ video: 'No video selected' }); setStage('camera'); return }
        if (!title.trim()) { setErrors({ title: 'Please add a title' }); return }
        setUploading(true); setErrors({}); setProgress(0)

        try {
            const { w: fw, h: fh } = frameSize.current
            const vw = videoDims?.width, vh = videoDims?.height
            // video pixels per editor pixel (the preview is cover-fitted into the frame)
            const k = vw && vh ? Math.min(vw / fw, vh / fh) : 1080 / fw

            setUploadLabel('Preparing text…')
            const fd = new FormData()
            const meta = []
            for (const o of overlays) {
                const r = await renderOverlayBlob(o, k)
                if (!r.blob) throw new Error('Could not prepare your text. Try removing it and adding it again.')
                fd.append('overlay_images[]', r.blob, `overlay-${meta.length}.png`)
                meta.push({ ...o, frame_w: Math.round(fw), frame_h: Math.round(fh), png_index: meta.length, png_scale: r.scale, png_w: r.width, png_h: r.height })
            }

            // Thumbnail that shows the creator's text (the server's automatic one is just a bare frame)
            if (overlays.length) {
                setUploadLabel('Making your cover…')
                const cover = await composeVideoCover(videoUrl, videoOverlays.map(o => ({ ...o })), { w: fw, h: fh }, videoDuration)
                if (cover) fd.append('cover_image', cover, 'cover.jpg')
            }

            fd.append('title', title.trim())
            fd.append('description', description.trim())
            fd.append('hashtags', hashtags.trim())
            fd.append('kind', kind)
            fd.append('product_ids', JSON.stringify(taggedIds))
            fd.append('text_overlays', JSON.stringify(meta))
            if (videoDuration) fd.append('duration_seconds', Math.max(1, Math.round(videoDuration)))
            fd.append('original_volume', String(muted || !hasOwnAudio ? 0 : originalVolume))
            fd.append('allow_sound_reuse', allowReuse ? '1' : '0')
            fd.append('rights', rights ? '1' : '0')
            fd.append('enhance', enhance ? '1' : '0')
            if (sound) {
                fd.append('sound_id', String(sound.sound.id))
                fd.append('sound_start', String(Math.round(sound.start)))
                if (sound.end) fd.append('sound_end', String(Math.round(sound.end * 10) / 10))
                fd.append('music_volume', String(sound.musicVolume))
            }

            // 1) Try to send the video straight to storage (fast, and keeps the big file off our web server).
            //    Any problem here (no direct support, CORS not set up yet, network) just falls back to step 2.
            setUploadLabel('Uploading…')
            let direct = false
            try {
                const { data: pre } = await axios.post('/api/videos/upload-url', { content_type: videoFile.type || 'video/mp4', size: videoFile.size })
                if (pre?.direct) {
                    await putToUrl(pre.url, pre.headers, videoFile, f => setProgress(Math.round(f * 100)))
                    fd.append('video_key', pre.key)
                    fd.append('video_token', pre.token)
                    direct = true
                }
            } catch { direct = false }

            // 2) Normal upload: the file goes with the form (or, if step 1 worked, just the small details)
            if (!direct) { fd.append('video', videoFile); setProgress(0) }
            else setUploadLabel('Posting…')
            // Only the small "details" request is retried after a gateway hiccup (502/503/504 or a dropped connection),
            // and only when the video is already in storage: the server recognises the same upload, so nothing is posted twice.
            let attempt = 0
            for (;;) {
                try {
                    await axios.post('/api/videos/upload', fd, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                        onUploadProgress: e => { if (!direct && e.total) setProgress(Math.round((e.loaded / e.total) * 100)) },
                    })
                    break
                } catch (e) {
                    const st = e.response?.status
                    const transient = !e.response || st === 502 || st === 503 || st === 504
                    if (!direct || !transient || attempt >= 3) throw e
                    attempt += 1
                    setUploadLabel(`Retrying (${attempt}/3)…`)
                    await new Promise(r => setTimeout(r, 1500 * attempt))
                }
            }
            setDone(true)
            setTimeout(() => router.visit('/seller/dashboard'), 2200)
        } catch (err) {
            if (err.response?.status === 409) {
                setErrors({ _general: 'Please verify your email before uploading videos.' })
                setTimeout(() => router.visit('/verify-email'), 1500)
                return
            }
            const d = err.response?.data
            const st = err.response?.status
            setErrors(d?.errors ?? { _general: st === 503 || st === 502 || st === 504
                ? `Our servers are busy right now (error ${st}). Your video is safe, please tap Post again in a moment.`
                : (d?.message ?? err.message ?? 'Upload failed.') })
            if (d?.errors?.video) setStage('camera')
        } finally {
            setUploading(false)
            setUploadLabel('')
        }
    }

    // ── Done ──────────────────────────────────────────────────────────────────
    if (done) {
        return (
            <>
                <Head title="Uploaded!" />
                <div style={{ position: 'fixed', inset: 0, background: '#0a0a0a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 20 }}>
                    <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'rgba(16,185,129,0.12)', border: '2px solid rgba(16,185,129,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'pop 0.5s cubic-bezier(0.34,1.56,0.64,1)' }}>
                        <RiCheckLine size={36} color="#10B981" />
                    </div>
                    <p style={{ color: '#fff', fontWeight: 800, fontSize: 22, margin: 0 }}>{photoMode ? 'Posted!' : 'Video uploaded!'}</p>
                    <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 14, margin: 0, textAlign: 'center', padding: '0 24px' }}>
                        {sound || overlays.length ? 'We are adding your sound and text. It goes live in a moment.' : 'Redirecting to your dashboard…'}
                    </p>
                    <div style={{ height: 3, width: 160, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}>
                        <div style={{ height: '100%', background: '#FF6B35', animation: 'fill 2.2s linear forwards' }} />
                    </div>
                </div>
                <style>{KEYFRAMES}</style>
            </>
        )
    }

    const soundPill = (extra) => (
        <button onClick={() => setSoundSheet(true)} aria-label="Add sound" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, maxWidth: '100%', padding: '8px 14px', borderRadius: 999, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.18)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', ...extra }}>
            <RiMusic2Fill size={14} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sound ? sound.sound.title : 'Add sound'}</span>
        </button>
    )

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <>
            <Head title="Create" />

            {confirmDiscard && (
                <ConfirmModal title="Discard this video?" message="Your video and edits will be lost." confirmLabel="Discard" onConfirm={() => { discardVideo(); setStage('camera') }} onClose={() => setConfirmDiscard(false)} />
            )}

            {/* ════ CAMERA ═══════════════════════════════════════════════ */}
            {stage === 'camera' && sound && (
                <div style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top) + 64px)', left: 0, right: 0, zIndex: 30, display: 'flex', justifyContent: 'center', padding: '0 70px', pointerEvents: 'none' }}>
                    <div style={{ pointerEvents: 'auto', maxWidth: '100%' }}>{soundPill()}</div>
                </div>
            )}
            {stage === 'camera' && (
                <CameraScreen
                    onCaptured={(file, secs, opts) => setVideo(file, secs, { silent: !!opts?.silent, poster: opts?.poster ?? null })}
                    enhance={enhance}
                    onToggleEnhance={toggleEnhance}
                    onGallery={() => fileInputRef.current?.click()}
                    onSound={() => setSoundSheet(true)}
                    hasSound={!!sound}
                    onRecordStart={recordMusicStart}
                    onRecordStop={recordMusicStop}
                    onClose={closeUploader}
                    showProductHint={!hasProducts}
                    onProductHint={() => setProductSheet(true)}
                />
            )}

            {/* ════ EDIT (preview + text + sound) ═══════════════════════ */}
            {stage === 'edit' && (
                <div ref={frameRef} style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
                    {photoMode ? (
                        <>
                            <PhotoCarousel photos={photos.map(p => p.url)} onIndex={setPhotoIdx} targetIndex={photoTarget} dotsBottom={150} showCounter={false} />
                            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.35), transparent 22%, transparent 70%, rgba(0,0,0,0.55))', pointerEvents: 'none' }} />
                        </>
                    ) : (
                    <PreviewVideo
                        ref={videoRef}
                        src={videoUrl}
                        muted={muted || !hasOwnAudio}
                        volume={originalVolume}
                        poster={posterUrl}
                        filter={enhance ? ENHANCE_CSS : undefined}
                        onSoundBlocked={() => { setMuted(true); setToast('Sound is off. Tap the speaker to turn it on.') }}
                        onStatus={setPreviewState}
                        onMetrics={m => { if (m.width) setVideoDims({ width: m.width, height: m.height }); if (m.duration && !videoDuration) setVideoDuration(Math.max(1, Math.round(m.duration))) }}
                    >
                        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.35), transparent 22%, transparent 70%, rgba(0,0,0,0.55))', pointerEvents: 'none' }} />
                    </PreviewVideo>
                    )}

                    <OverlayLayer
                        overlays={overlays}
                        frameRef={frameRef}
                        hiddenId={editor?.initial?.id ?? null}
                        onUpdate={updateOverlay}
                        onRemove={removeOverlay}
                        onEdit={editOverlay}
                        onGesture={setGesturing}
                    />

                    <div style={{ opacity: gesturing ? 0 : 1, transition: 'opacity 0.15s', pointerEvents: gesturing ? 'none' : 'auto' }}>
                        {/* Top: sound pill + product nudge */}
                        <div style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 14px)', left: 16, right: 80, zIndex: 20, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
                            {soundPill()}
                            {!hasProducts && (
                                <button onClick={() => setProductSheet(true)} style={S.hintPill}>
                                    <RiShoppingBag3Line size={13} /> Create &amp; tag a product to get more sales
                                </button>
                            )}
                        </div>

                        {/* Right tools */}
                        <div style={{ position: 'absolute', right: 14, top: 'calc(env(safe-area-inset-top) + 14px)', zIndex: 20, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
                            <button onClick={() => setEditor({ initial: null })} aria-label="Add text" style={S.toolBtn}>
                                <span style={{ fontSize: 18, fontWeight: 900, letterSpacing: '-0.02em' }}>Aa</span>
                                <span style={S.toolLabel}>Text</span>
                            </button>
                            <button onClick={() => setSoundSheet(true)} aria-label="Sound" style={S.toolBtn}>
                                <RiMusic2Fill size={20} />
                                <span style={S.toolLabel}>Sound</span>
                            </button>
                            {!photoMode && <button onClick={toggleEnhance} aria-label="Enhance" aria-pressed={enhance} style={{ ...S.toolBtn, color: enhance ? '#FF6B35' : '#fff' }}>
                                <RiMagicLine size={20} />
                                <span style={S.toolLabel}>Enhance</span>
                            </button>}
                            {hasOwnAudio && (
                                <button onClick={() => setMuted(m => !m)} aria-label={muted ? 'Unmute video' : 'Mute video'} style={S.toolBtn}>
                                    {muted ? <RiVolumeMuteLine size={20} /> : <RiVolumeUpLine size={20} />}
                                    <span style={S.toolLabel}>{muted ? 'Muted' : 'Volume'}</span>
                                </button>
                            )}
                        </div>

                        {photoMode && (
                            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 84px)', zIndex: 20, display: 'flex', gap: 8, padding: '0 16px', overflowX: 'auto', scrollbarWidth: 'none', alignItems: 'center' }}>
                                {photos.map((p, i) => (
                                    <div key={p.id} style={{ position: 'relative', flex: '0 0 auto' }}>
                                        <button onClick={() => { setPhotoIdx(i); setPhotoTarget({ i, t: Date.now() }) }} aria-label={`Photo ${i + 1}`}
                                            style={{ width: 44, height: 56, borderRadius: 10, padding: 0, overflow: 'hidden', cursor: 'pointer', background: '#111', border: i === photoIdx ? '2px solid #FF6B35' : '2px solid rgba(255,255,255,0.25)' }}>
                                            <img src={p.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                        </button>
                                        {i === photoIdx && (
                                            <button onClick={() => removePhoto(p.id)} aria-label="Remove photo" style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%', border: 0, background: '#EF4444', color: '#fff', fontSize: 13, lineHeight: '20px', cursor: 'pointer', padding: 0 }}>×</button>
                                        )}
                                    </div>
                                ))}
                                {photos.length < 30 && (
                                    <button onClick={() => fileInputRef.current?.click()} aria-label="Add more photos" style={{ flex: '0 0 auto', width: 44, height: 56, borderRadius: 10, border: '2px dashed rgba(255,255,255,0.35)', background: 'rgba(0,0,0,0.4)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><RiAddLine size={20} /></button>
                                )}
                                <span style={{ flex: '0 0 auto', color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: 700, paddingLeft: 4 }}>{photoIdx + 1}/{photos.length}</span>
                            </div>
                        )}

                        {overlays.length === 0 && !photoMode && (
                            <p style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom) + 96px)', textAlign: 'center', margin: 0, color: 'rgba(255,255,255,0.6)', fontSize: 12, zIndex: 15, pointerEvents: 'none' }}>
                                Tap <strong style={{ color: '#fff' }}>Aa</strong> to add text, <strong style={{ color: '#fff' }}>Sound</strong> for music, or just tap Next
                            </p>
                        )}

                        {/* Bottom: Back / Next */}
                        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20, padding: '16px 16px calc(env(safe-area-inset-bottom) + 16px)', display: 'flex', gap: 10 }}>
                            <button onClick={editBack} style={{ ...S.outlineBtn, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(10px)', flex: '0 0 auto' }}>
                                <RiArrowLeftLine size={16} /> Back
                            </button>
                            <button onClick={() => setStage('details')} style={{ ...S.primaryBtn, flex: 1 }}>
                                Next <RiArrowRightLine size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ════ DETAILS → POST ═══════════════════════════════════════ */}
            {stage === 'details' && (
                <div style={{ position: 'fixed', inset: 0, background: '#0a0a0a', color: '#fff', overflowY: 'auto' }}>
                    <div style={{ maxWidth: 520, margin: '0 auto', padding: 'calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 120px)' }}>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                            <button onClick={() => setStage('edit')} disabled={uploading} aria-label="Back" style={S.iconBtn}><RiArrowLeftLine size={18} /></button>
                            <div style={{ flex: 1 }}>
                                <h1 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Post details</h1>
                                <p style={{ margin: 0, fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Last step · add details, tag a product, post</p>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 5, marginBottom: 18 }}>
                            {[0, 1, 2].map(i => <div key={i} style={{ flex: 1, height: 3, borderRadius: 999, background: i < 2 ? '#10B981' : '#FF6B35' }} />)}
                        </div>

                        {errors._general && <div style={{ ...S.errBanner, marginBottom: 14 }}>{errors._general}</div>}
                        {errors.video && <div style={{ ...S.errBanner, marginBottom: 14 }}>{Array.isArray(errors.video) ? errors.video[0] : errors.video}</div>}

                        {/* Video summary */}
                        <div style={{ display: 'flex', gap: 12, alignItems: 'center', background: '#111', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 16, padding: 10, marginBottom: 16 }}>
                            <div style={{ width: 54, aspectRatio: '9/16', borderRadius: 10, overflow: 'hidden', background: '#000', flexShrink: 0 }}>
                                {photoMode
                                    ? <img src={photos[0]?.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    : <video src={videoUrl ? `${videoUrl}#t=0.1` : undefined} muted playsInline preload="metadata" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>{photoMode ? `Your photo post · ${photos.length} photo${photos.length === 1 ? '' : 's'}` : `Your video${videoDuration ? ` · ${fmtTime(videoDuration)}` : ''}`}</p>
                                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>
                                    {[overlays.length > 0 ? `${overlays.length} text${overlays.length !== 1 ? 's' : ''}` : null, sound ? `♪ ${sound.sound.title}` : null].filter(Boolean).join(' · ') || 'No text or sound added'}
                                </p>
                            </div>
                            <button onClick={() => setStage('edit')} disabled={uploading} style={{ background: 'rgba(255,255,255,0.06)', border: 'none', borderRadius: 999, padding: '7px 14px', color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Edit</button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                            <SCard title="Title *">
                                <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Give your video a catchy title…" maxLength={100} style={S.inp} />
                                <CHint n={title.length} max={100} />
                                {errors.title && <p style={S.errTxt}>{Array.isArray(errors.title) ? errors.title[0] : errors.title}</p>}
                            </SCard>

                            <SCard title="Description">
                                {mp.sheet}
                                <textarea ref={descRef} value={description} onChange={e => { setDescription(e.target.value); mp.check(e.target) }} onClick={e => mp.check(e.target)} placeholder="Tell people what your video is about…" maxLength={1000} rows={4} style={{ ...S.inp, resize: 'none', lineHeight: 1.6 }} />
                                <CHint n={description.length} max={1000} />
                            </SCard>

                            {taggedIds.length === 0 && (
                                <SCard title="What kind of video is this?">
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                                        {[['entertainment', 'Fun / Story'], ['haul', 'Haul'], ['review', 'Review']].map(([k, l]) => (
                                            <button key={k} type="button" onClick={() => setKind(k)}
                                                style={{ padding: '11px 6px', borderRadius: 12, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: '1px solid ' + (kind === k ? 'rgba(255,107,53,0.5)' : 'rgba(255,255,255,0.1)'), background: kind === k ? 'rgba(255,107,53,0.12)' : 'rgba(255,255,255,0.04)', color: kind === k ? '#FF6B35' : 'rgba(255,255,255,0.6)' }}>{l}</button>
                                        ))}
                                    </div>
                                    <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, margin: '8px 0 0', lineHeight: 1.5 }}>
                                        Fun, hauls and reviews get shown to everyone on For You. {isSeller ? 'Tag a product below to turn this into a shopping video that also appears in the Shop tab.' : ''}
                                    </p>
                                </SCard>
                            )}

                            {/* zIndex lifts the suggestion list above the Sound card below it */}
                            <div style={{ position: 'relative', zIndex: 30 }}>
                            <SCard title="Hashtags">
                                <div style={{ position: 'relative' }}>
                                    <RiHashtag size={13} color="rgba(255,255,255,0.3)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                                    <HashtagInput value={hashtags} onChange={setHashtags} kind="videos" placeholder="fashion trending ootd naija" inputStyle={{ ...S.inp, paddingLeft: 30, width: '100%', boxSizing: 'border-box' }} />
                                </div>
                                <p style={{ color: 'rgba(255,255,255,0.25)', fontSize: 11, margin: '4px 0 0' }}>Space-separated, no # needed</p>
                            </SCard>
                            </div>

                            {/* Sound: what plays on the video + whether others can reuse your own audio */}
                            <SCard title="Sound" action={<button onClick={() => setSoundSheet(true)} disabled={uploading} style={{ background: 'rgba(255,255,255,0.06)', border: 'none', borderRadius: 999, padding: '5px 12px', color: '#FF6B35', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{sound ? 'Change' : 'Add'}</button>}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: '10px 12px' }}>
                                    <SoundMarquee
                                        sound={sound ? sound.sound : null}
                                        username={authUser?.username}
                                        style={{ flex: 1, maxWidth: 'none', minWidth: 0 }}
                                    />
                                    {sound && <button onClick={() => setSound(null)} disabled={uploading} aria-label="Remove sound" style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.45)', fontSize: 12, cursor: 'pointer' }}>Remove</button>}
                                </div>
                                <p style={{ margin: 0, fontSize: 12, color: 'rgba(255,255,255,0.4)', lineHeight: 1.5 }}>
                                    {sound
                                        ? `Mixed in from ${fmtTime(sound.start)}${sound.end ? ` to ${fmtTime(sound.end)}` : ''} at ${Math.round(sound.musicVolume * 100)}% volume${hasOwnAudio ? `, your own audio at ${muted ? 0 : Math.round(originalVolume * 100)}%` : ''}. This credit shows under your video.`
                                        : hasOwnAudio ? 'Your video plays with its own audio. Add music from the library, or record your own sound.' : 'Silent video. Add a sound to bring it to life.'}
                                </p>
                                {hasOwnAudio && !sound && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 4 }}>
                                        <div style={{ flex: 1 }}>
                                            <p style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>Let others use your sound</p>
                                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>Other creators can pick your video&apos;s original audio.</p>
                                        </div>
                                        <button onClick={() => setAllowReuse(v => !v)} role="switch" aria-checked={allowReuse} aria-label="Allow sound reuse" style={{ width: 44, height: 24, borderRadius: 999, background: allowReuse ? '#10B981' : 'rgba(255,255,255,0.12)', border: 'none', cursor: 'pointer', position: 'relative', transition: 'background 0.25s', flexShrink: 0 }}>
                                            <span style={{ position: 'absolute', top: 3, left: allowReuse ? 23 : 3, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left 0.25s cubic-bezier(0.34,1.56,0.64,1)' }} />
                                        </button>
                                    </div>
                                )}
                            </SCard>

                            {/* Products */}
                            {!isSeller ? null : !hasProducts ? (
                                <div style={{ background: 'linear-gradient(160deg, rgba(255,107,53,0.12), rgba(255,107,53,0.03))', border: '1px solid rgba(255,107,53,0.3)', borderRadius: 18, padding: '22px 18px', textAlign: 'center' }}>
                                    <div style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(255,107,53,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                                        <RiShoppingBag3Line size={22} color="#FF6B35" />
                                    </div>
                                    <p style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 800 }}>You have no product to tag yet</p>
                                    <p style={{ margin: '0 0 16px', fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.55 }}>
                                        Create and tag a product to get more sales. Viewers can buy straight from your video.
                                    </p>
                                    <button onClick={() => setProductSheet(true)} style={{ ...S.primaryBtn, margin: '0 auto', padding: '12px 24px' }}>
                                        <RiAddLine size={16} /> Create a product
                                    </button>
                                </div>
                            ) : (
                                <SCard
                                    title="Tag Products"
                                    badge={taggedIds.length > 0 ? `${taggedIds.length} selected` : null}
                                    action={<button onClick={() => setProductSheet(true)} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(255,107,53,0.12)', border: 'none', borderRadius: 999, padding: '5px 10px', color: '#FF6B35', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}><RiAddLine size={12} /> New</button>}
                                >
                                    {taggedIds.length === 0 && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 12, background: 'rgba(255,107,53,0.08)', border: '1px solid rgba(255,107,53,0.2)', color: '#FF9F7A', fontSize: 12, lineHeight: 1.4 }}>
                                            <RiShoppingBag3Line size={14} style={{ flexShrink: 0 }} /> Tag a product to get more sales.
                                        </div>
                                    )}
                                    {products.length > 5 && (
                                        <div style={{ position: 'relative' }}>
                                            <RiPriceTag3Line size={13} color="rgba(255,255,255,0.3)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                                            <input value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder="Search products…" style={{ ...S.inp, padding: '10px 14px 10px 30px', fontSize: 12 }} />
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                                        {filteredProducts.map(product => {
                                            const tagged = taggedIds.includes(product.id)
                                            return (
                                                <button key={product.id} onClick={() => toggleProduct(product.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, border: `1px solid ${tagged ? 'rgba(255,107,53,0.45)' : 'rgba(255,255,255,0.07)'}`, background: tagged ? 'rgba(255,107,53,0.08)' : 'rgba(255,255,255,0.02)', cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s' }}>
                                                    <div style={{ width: 38, height: 38, borderRadius: 8, overflow: 'hidden', background: 'rgba(255,255,255,0.06)', flexShrink: 0 }}>
                                                        {product.primary_image && <img src={product.primary_image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                                                    </div>
                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <p style={{ color: '#fff', fontSize: 12, fontWeight: 500, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{product.name}</p>
                                                        <p style={{ color: '#FF6B35', fontSize: 12, fontWeight: 700, margin: '2px 0 0' }}>₦{Number(product.price).toLocaleString()}</p>
                                                    </div>
                                                    <div style={{ width: 20, height: 20, borderRadius: '50%', background: tagged ? '#FF6B35' : 'rgba(255,255,255,0.08)', border: tagged ? 'none' : '1.5px solid rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                        {tagged && <RiCheckLine size={11} color="#fff" />}
                                                    </div>
                                                </button>
                                            )
                                        })}
                                        {filteredProducts.length === 0 && <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 13, textAlign: 'center', padding: '14px 0', margin: 0 }}>No products found</p>}
                                    </div>
                                </SCard>
                            )}

                            {uploading && (
                                <div style={{ background: '#111', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 14, padding: '14px 16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                        <span style={{ color: '#fff', fontSize: 13, fontWeight: 600 }}>{uploadLabel || 'Uploading…'}</span>
                                        <span style={{ color: '#FF6B35', fontWeight: 700 }}>{progress}%</span>
                                    </div>
                                    <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}>
                                        <div style={{ height: '100%', width: `${progress}%`, background: 'linear-gradient(90deg,#FF6B35,#ff8c00)', borderRadius: 999, transition: 'width 0.3s ease' }} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Bottom: Back / Post */}
                    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 30, background: 'linear-gradient(to top, #0a0a0a 65%, transparent)', padding: '28px 16px calc(env(safe-area-inset-bottom) + 14px)' }}>
                        <label style={{ maxWidth: 520, margin: '0 auto 10px', display: 'flex', gap: 9, alignItems: 'flex-start', color: 'rgba(255,255,255,0.6)', fontSize: 12, lineHeight: 1.45, cursor: 'pointer' }}>
                            <input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} disabled={uploading} style={{ marginTop: 2, accentColor: '#FF6B35', width: 16, height: 16, flexShrink: 0 }} />
                            <span>I own or have permission to use everything in this video, including the music. I understand it can be removed if a rights holder reports it. <a href="/copyright" target="_blank" rel="noreferrer" style={{ color: '#FF6B35' }}>Copyright policy</a></span>
                        </label>
                        <div style={{ maxWidth: 520, margin: '0 auto', display: 'flex', gap: 10 }}>
                            <button onClick={() => setStage('edit')} disabled={uploading} style={{ ...S.outlineBtn, flex: '0 0 auto' }}><RiArrowLeftLine size={16} /> Back</button>
                            <button onClick={handleUpload} disabled={uploading || !rights} style={{ ...S.primaryBtn, flex: 1, opacity: uploading || !rights ? 0.55 : 1 }}>
                                {uploading ? <><Spinner />{uploadLabel === 'Uploading…' ? `${progress}%` : uploadLabel}</> : <><RiUploadCloud2Line size={17} /> Post</>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ════ Text editor ══════════════════════════════════════════ */}
            {editor && (
                <TextEditor
                    key={editor.initial?.id ?? 'new'}
                    initial={editor.initial}
                    defaults={textDefaults}
                    frameW={frameSize.current.w}
                    frameH={frameSize.current.h}
                    onDone={finishText}
                    onCancel={() => setEditor(null)}
                />
            )}

            <SoundSheet
                open={soundSheet}
                onClose={() => setSoundSheet(false)}
                current={sound}
                originalVolume={muted ? 0 : originalVolume}
                hasOwnAudio={hasOwnAudio}
                videoDuration={videoDuration}
                isAdmin={isAdmin}
                onApply={applySound}
                onRemove={() => { setSound(null); setSoundSheet(false) }}
            />
            <ProductSheet open={productSheet} onClose={() => setProductSheet(false)} onCreated={handleProductCreated} />

            {/* Preparing a photo */}
            {preparing && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 250, background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(8px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
                    <Spinner size={30} />
                    <p style={{ margin: 0, color: '#fff', fontSize: 14, fontWeight: 700 }}>Getting your photo ready…</p>
                    <p style={{ margin: 0, color: 'rgba(255,255,255,0.45)', fontSize: 12 }}>This takes about {PHOTO_SECONDS} seconds</p>
                </div>
            )}

            {toast && (
                <div style={{ position: 'fixed', top: 'calc(env(safe-area-inset-top) + 16px)', left: '50%', transform: 'translateX(-50%)', zIndex: 300, maxWidth: '90vw', padding: '10px 18px', borderRadius: 999, background: 'rgba(16,185,129,0.95)', color: '#fff', fontSize: 13, fontWeight: 700, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', animation: 'pop 0.3s ease', textAlign: 'center' }}>
                    {toast}
                </div>
            )}

            <audio ref={musicRef} loop preload="auto" />
            <input ref={fileInputRef} type="file" accept="video/*,image/*" multiple onChange={e => { handleFiles(e.target.files); e.target.value = '' }} style={{ display: 'none' }} />
            <input ref={nativeInputRef} type="file" onChange={e => { handleFile(e.target.files?.[0]); e.target.value = '' }} style={{ display: 'none' }} />
            <style>{KEYFRAMES}</style>
        </>
    )
}

// Full-screen, no app layout / navbar
Upload.layout = page => page

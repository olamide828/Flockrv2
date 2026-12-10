import MediaLightbox from '@/Components/Chat/MediaLightbox'

/** Dispute photos/videos open in the same lightbox as chat, so videos use our own player controls. */
export default function DisputeLightbox({ items = [], startIdx = 0, onClose }) {
  const mediaMessages = items.map((it, i) => ({
    id: `dispute-${i}`,
    media_url: it.url,
    media_type: it.type === 'video' ? 'video' : 'image',
    sender_id: -1,
    created_at: it.created_at || new Date().toISOString(),
    body: null,
  }))
  return (
    <MediaLightbox
      mediaMessages={mediaMessages}
      startIndex={startIdx}
      senderName=""
      canDeleteMsg={() => false}
      fmtTime={() => ''}
      onReply={() => {}}
      onDelete={() => {}}
      onClose={onClose}
    />
  )
}

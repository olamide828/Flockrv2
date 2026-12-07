import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { RiPushpinFill, RiFileCopyLine, RiFlagLine, RiDeleteBinLine, RiReplyLine } from 'react-icons/ri'
import Av from '@/Components/Community/Av'

function Item({ icon: Icon, label, onClick, danger }) {
  return (
    <button type="button" onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', padding: '14px 20px', background: 'none', border: 'none', cursor: 'pointer', color: danger ? '#EF4444' : '#fff', fontSize: 15, fontWeight: 600, textAlign: 'left' }}>
      <Icon size={20} style={{ flexShrink: 0 }} />{label}
    </button>
  )
}

/** ⋯ options for a community comment — same options as video comments. */
export default function CommentMenuSheet({ comment, isReply, meId, postOwnerId, onClose, onReply, onPin, onReport, onDelete, onCopied }) {
  const openedAt = useRef(Date.now())
  const outside = () => { if (Date.now() - openedAt.current > 400) onClose() }
  const mine = meId && comment.user?.id === meId
  const owner = meId && meId === postOwnerId
  return createPortal(
    <>
      <div onClick={outside} style={{ position: 'fixed', inset: 0, zIndex: 5300, background: 'rgba(0,0,0,0.55)' }} />
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 5301, maxWidth: 560, margin: '0 auto', background: 'rgba(22,22,24,0.98)', borderRadius: '20px 20px 0 0', borderTop: '1px solid rgba(255,255,255,0.1)', paddingBottom: 'calc(10px + env(safe-area-inset-bottom,0px))' }}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}><div style={{ width: 36, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.2)' }} /></div>
        <div style={{ display: 'flex', gap: 10, padding: '4px 18px 12px', alignItems: 'center' }}>
          <Av user={comment.user} size={34} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, color: '#fff', fontSize: 13, fontWeight: 700 }}>{comment.user?.name}</p>
            <p style={{ margin: '1px 0 0', color: 'rgba(255,255,255,0.55)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{comment.body}</p>
          </div>
        </div>
        <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '0 18px 4px' }} />
        <Item icon={RiReplyLine} label="Reply" onClick={() => { onClose(); onReply?.(comment, isReply) }} />
        {owner && !isReply && <Item icon={RiPushpinFill} label={comment.is_pinned ? 'Unpin comment' : 'Pin comment'} onClick={() => { onClose(); onPin?.(comment) }} />}
        {comment.body && <Item icon={RiFileCopyLine} label="Copy text" onClick={() => { navigator.clipboard?.writeText(comment.body).then(() => onCopied?.()).catch(() => {}); onClose() }} />}
        {meId && !mine && <Item icon={RiFlagLine} label="Report comment" onClick={() => { onClose(); onReport?.(comment) }} />}
        {mine && <Item icon={RiDeleteBinLine} danger label="Delete comment" onClick={() => { onClose(); onDelete?.(comment, isReply) }} />}
      </div>
    </>,
    document.body
  )
}

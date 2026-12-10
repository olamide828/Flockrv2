import { useState } from 'react'
import { Head, Link, router, usePage } from '@inertiajs/react'
import AppLayout from '@/Layouts/AppLayout'
import axios from 'axios'
import {
  RiArrowLeftLine,
  RiTimeLine,
  RiCheckboxCircleLine,
  RiRefreshLine,
  RiArchiveDrawerLine,
  RiTruckLine,
  RiGiftLine,
  RiCloseCircleLine,
  RiArrowGoBackLine,
  RiMapPinLine,
  RiStoreLine,
  RiVerifiedBadgeFill,
  RiArrowRightLine,
  RiShieldCheckLine,
  RiPhoneLine,
  RiUserLine,
  RiShoppingBagLine,
  RiFileCopyLine,
  RiCheckLine,
  RiSecurePaymentLine,
  RiLoader4Line,
  RiBankCardLine,
  RiAlertLine,
} from 'react-icons/ri'
import DisputeModal from './DisputeModal'
import VerifiedBadge from '@/Components/VerifiedBadge';
import DisputeThread from './DisputeThread'
import OrderSummary from '@/Components/Order/OrderSummary'
import TrackingTimeline, { ProgressStages } from '@/Components/Order/TrackingTimeline'
import ConfirmModal from '@/Components/Community/ConfirmModal'
import ReleaseConfirmModal from '@/Components/Order/ReleaseConfirmModal'
import ReturnModal from '@/Components/Order/ReturnModal'
import ReturnPanel from '@/Components/Order/ReturnPanel'

const STATUS_CONFIG = {
  pending:    { label: 'Pending',    bg: 'rgba(234,179,8,0.12)',    text: '#EAB308', Icon: RiTimeLine           },
  paid:       { label: 'Paid',       bg: 'rgba(16,185,129,0.12)',   text: '#10B981', Icon: RiCheckboxCircleLine },
  confirmed:  { label: 'Confirmed',  bg: 'rgba(59,130,246,0.12)',   text: '#3B82F6', Icon: RiRefreshLine        },
  processing: { label: 'Processing', bg: 'rgba(59,130,246,0.12)',   text: '#3B82F6', Icon: RiArchiveDrawerLine  },
  shipped:    { label: 'Shipped',    bg: 'rgba(139,92,246,0.12)',   text: '#8B5CF6', Icon: RiTruckLine          },
  delivered:  { label: 'Delivered',  bg: 'rgba(16,185,129,0.12)',   text: '#10B981', Icon: RiGiftLine           },
  cancelled:  { label: 'Cancelled',  bg: 'rgba(239,68,68,0.12)',    text: '#EF4444', Icon: RiCloseCircleLine    },
  refunded:   { label: 'Refunded',   bg: 'rgba(156,163,175,0.12)', text: '#9CA3AF', Icon: RiArrowGoBackLine    },
  return_requested: { label: 'Return requested', bg: 'rgba(245,158,11,0.12)', text: '#F59E0B', Icon: RiArrowGoBackLine },
  return_approved:  { label: 'Return approved',  bg: 'rgba(59,130,246,0.12)', text: '#3B82F6', Icon: RiArrowGoBackLine },
  disputed:   { label: 'Disputed',   color: 'rgba(156,163,175,0.12)',text: '#F59E0B', Icon: RiAlertLine    },
}

const TRACKING_STEPS = [
  { key: 'pending',    label: 'Order Placed',  Icon: RiShoppingBagLine   },
  { key: 'paid',       label: 'Payment',       Icon: RiCheckboxCircleLine },
  { key: 'confirmed',  label: 'Confirmed',     Icon: RiRefreshLine        },
  { key: 'processing', label: 'Processing',    Icon: RiArchiveDrawerLine  },
  { key: 'shipped',    label: 'Shipped',       Icon: RiTruckLine          },
  { key: 'delivered',  label: 'Delivered',     Icon: RiGiftLine           },
]

function fmt(d) {
  return new Date(d).toLocaleDateString('en-NG', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export default function OrderShow({ order, return: ret }) {
  const { auth } = usePage().props
  const [cancelling,      setCancelling]      = useState(false)
  const [copied,          setCopied]          = useState(false)
  const [resumingPayment, setResumingPayment] = useState(false)
  const [toast,           setToast]           = useState(null)
  const [showDispute, setShowDispute] = useState(false)
const [disputeThread, setDisputeThread] = useState(null)
const hasDispute = !!order.dispute
  const [confirmingReceipt, setConfirmingReceipt] = useState(false)
  const [confirmAsk, setConfirmAsk] = useState(null) // 'receipt' | 'cancel'
  const [showReturn, setShowReturn] = useState(false)

  const showToast = (msg, type = 'error') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 4000)
  }

  const cfg        = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending
  const StatusIcon = cfg.Icon
  const isBuyer    = auth?.user?.id === order.buyer_id
  const isSeller   = auth?.user?.id === order.seller_id

  const canCancel  = isBuyer && ['pending', 'paid', 'confirmed'].includes(order.status)
  const canResume  = isBuyer && order.status === 'pending'


  const canDispute = isBuyer && ['paid', 'confirmed', 'processing', 'shipped', 'delivered'].includes(order.status)

  const handleConfirmReceipt = async () => {
  setConfirmingReceipt(true)
  try {
    const { data } = await axios.post(`/api/orders/${order.id}/confirm-receipt`, { checked: true })
    showToast(data.message, 'success')
    router.reload()
  } catch (err) {
    showToast(err.response?.data?.message ?? 'Failed to confirm receipt.')
  } finally {
    setConfirmingReceipt(false)
    setConfirmAsk(null)
  }
}

const canConfirmReceipt = isBuyer && order.status === 'delivered' && !order.escrow_released_at

const openDisputeThread = async () => {
  try {
    const { data } = await axios.get(`/api/disputes/${order.dispute?.id ?? ret?.case?.id}`)
    setDisputeThread(data)
  } catch {
    showToast('Could not load dispute.')
  }
}

  const currentStepIdx = TRACKING_STEPS.findIndex(s => s.key === order.status)
  const showTracking   = !['cancelled', 'refunded', 'return_requested', 'return_approved'].includes(order.status)

  const handleResumePayment = async () => {
    setResumingPayment(true)
    try {
      const { data } = await axios.post('/api/orders/resume-payment', { order_id: order.id })
      window.location.href = data.authorization_url
    } catch (err) {
      showToast(err.response?.data?.message ?? 'Could not resume payment. Please try again.')
    } finally {
      setResumingPayment(false)
    }
  }

  const handleCancel = async () => {
    setCancelling(true)
    try {
      await axios.post(`/api/orders/${order.id}/cancel`, { reason: 'Cancelled by buyer' })
      router.reload()
    } catch (err) {
      showToast(err.response?.data?.message ?? 'Failed to cancel order.')
    } finally { setCancelling(false) }
  }

  const handleCopyRef = async () => {
    await navigator.clipboard.writeText(order.reference).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <Head title={`Order ${order.reference}`} />

      <div style={{ height: '100%', overflowY: 'auto', background: '#0A0A0A', color: '#fff', fontFamily: '"DM Sans", sans-serif' }}>

        {/* Top bar */}
        <div style={{ position: 'sticky', top: 0, zIndex: 20, background: 'rgba(10,10,10,0.92)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={() => window.history.back()} style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}>
            <RiArrowLeftLine size={18} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, color: '#fff', fontWeight: 700, fontSize: 14, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{order.reference}</p>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>{fmt(order.created_at)}</p>
          </div>
          <button onClick={handleCopyRef} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.5)', fontSize: 12, flexShrink: 0 }}>
            {copied
              ? <><RiCheckLine size={13} color="#10B981" /><span style={{ color: '#10B981' }}>Copied</span></>
              : <><RiFileCopyLine size={13} />Copy ref</>
            }
          </button>
        </div>

        <div style={{ maxWidth: 680, margin: '0 auto', padding: '20px 16px 100px', display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Complete payment banner */}
          {canResume && (
            <div style={{ background: 'linear-gradient(135deg, rgba(255,107,53,0.15), rgba(255,107,53,0.05))', border: '1px solid rgba(255,107,53,0.3)', borderRadius: 24, padding: '20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 48, height: 48, borderRadius: 16, background: 'rgba(255,107,53,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <RiBankCardLine size={24} color="#FF6B35" />
                </div>
                <div>
                  <p style={{ margin: 0, color: '#FF6B35', fontWeight: 700, fontSize: 15 }}>Payment Incomplete</p>
                  <p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,0.5)', fontSize: 13, lineHeight: 1.4 }}>
                    Your order was created but payment wasn't completed. Complete payment to confirm your order.
                  </p>
                </div>
              </div>
              <button
                onClick={handleResumePayment}
                disabled={resumingPayment}
                style={{ width: '100%', padding: '15px', borderRadius: 16, background: resumingPayment ? 'rgba(255,107,53,0.5)' : '#FF6B35', border: 'none', cursor: resumingPayment ? 'not-allowed' : 'pointer', color: '#fff', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, transition: 'opacity 0.2s' }}
              >
                {resumingPayment
                  ? <><RiLoader4Line size={18} style={{ animation: 'spin 0.8s linear infinite' }} /> Redirecting to Paystack...</>
                  : <><RiSecurePaymentLine size={18} /> Complete Payment · ₦{Number(order.total).toLocaleString()}</>
                }
              </button>
              <p style={{ margin: 0, textAlign: 'center', color: 'rgba(255,255,255,0.3)', fontSize: 11 }}>
                You will be redirected to Paystack's secure payment page
              </p>
            </div>
          )}

          {/* Status hero */}
          <div style={{ background: '#111', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 24, padding: '24px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 56, height: 56, borderRadius: 18, background: cfg.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <StatusIcon size={26} color={cfg.text} />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ margin: '0 0 3px', color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>Order Status</p>
              <p style={{ margin: 0, color: cfg.text, fontWeight: 800, fontSize: 20 }}>{cfg.label}</p>
              {order.paid_at && <p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>Paid {fmt(order.paid_at)}</p>}
              {order.status === 'pending' && !order.paid_at && (
                <p style={{ margin: '3px 0 0', color: 'rgba(234,179,8,0.7)', fontSize: 11 }}>Awaiting payment</p>
              )}
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <p style={{ margin: 0, color: '#FF6B35', fontWeight: 800, fontSize: 22 }}>₦{Number(order.total).toLocaleString()}</p>
              <p style={{ margin: '3px 0 0', color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>{order.items?.length} item{order.items?.length !== 1 ? 's' : ''}</p>
            </div>
          </div>

          {/* Tracking (real courier events with timestamps) */}
          {showTracking && <ProgressStages order={order} />}
          {showTracking && <TrackingTimeline order={order} />}

          {/* Cancelled / Refunded notice */}
          {['cancelled', 'refunded'].includes(order.status) && (
            <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 16, padding: '14px 18px' }}>
              <p style={{ margin: '0 0 4px', color: '#EF4444', fontWeight: 700, fontSize: 14 }}>
                {order.status === 'cancelled' ? 'Order Cancelled' : 'Order Refunded'}
              </p>
              {order.cancellation_reason && (
                <p style={{ margin: 0, color: 'rgba(239,68,68,0.7)', fontSize: 13 }}>{order.cancellation_reason}</p>
              )}
            </div>
          )}

          {/* Track Order button — shown for active deliveries */}
{!['pending', 'cancelled', 'refunded'].includes(order.status) && (
    <Link
        href={`/orders/${order.id}/tracking`}
        style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '13px',
            background: 'rgba(139,92,246,0.1)',
            border: '1px solid rgba(139,92,246,0.25)',
            borderRadius: 14,
            color: '#8B5CF6',
            fontSize: 14,
            fontWeight: 700,
            textDecoration: 'none',
            marginBottom: 10,
        }}
    >
        <RiTruckLine size={16} />
        Track Delivery
    </Link>
)}

          {/* Same summary as the Success and Tracking pages */}
          <OrderSummary order={order} />

          {/* Trust badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.15)', borderRadius: 16 }}>
            <RiShieldCheckLine size={18} color="#10B981" />
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
              Protected by Flockr Buyer Protection. Secure payment via Paystack.
            </p>
          </div>

          {/* Seller view CTA */}
          {isSeller && (
            <Link href="/seller/orders" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '13px', borderRadius: 16, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.6)', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>
              <RiStoreLine size={16} /> View all your orders
            </Link>
          )}

          {/* Cancel button */}
          {canCancel && (
            <button
              onClick={() => setConfirmAsk('cancel')}
              disabled={cancelling}
              style={{ width: '100%', padding: '14px', borderRadius: 16, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#EF4444', fontWeight: 700, fontSize: 14, cursor: cancelling ? 'not-allowed' : 'pointer', opacity: cancelling ? 0.6 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <RiCloseCircleLine size={17} />
              {cancelling ? 'Cancelling...' : 'Cancel Order'}
            </button>
          )}

          {canConfirmReceipt && (
  <button
    onClick={() => setConfirmAsk('receipt')}
    disabled={confirmingReceipt}
    style={{ width: '100%', padding: '14px', borderRadius: 16, background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)', color: '#10B981', fontWeight: 700, fontSize: 14, cursor: confirmingReceipt ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: confirmingReceipt ? 0.6 : 1 }}
  >
    <RiCheckboxCircleLine size={17} />
    {confirmingReceipt ? 'Confirming...' : 'Confirm Receipt & Release Payment'}
  </button>
)}

          {/* Returns */}
          {ret?.case && <ReturnPanel ret={ret} isBuyer={isBuyer} isSeller={isSeller} onChanged={() => router.reload()} onOpenThread={openDisputeThread} showToast={showToast} />}
          {isBuyer && ret?.eligibility?.ok && !ret?.case && (
            <div>
              <button onClick={() => setShowReturn(true)} style={{ width: '100%', padding: '13px', borderRadius: 16, background: 'rgba(255,92,0,0.08)', border: '1px solid rgba(255,92,0,0.25)', color: '#ff8a4d', fontWeight: 700, fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <RiArrowGoBackLine size={16} /> Request a return
              </button>
              <p style={{ margin: '6px 4px 0', fontSize: 11.5, color: 'rgba(255,255,255,0.4)', textAlign: 'center' }}>{ret.eligibility.safety_net ? 'Wrong or damaged items only, for a few more hours.' : ret.eligibility.policy?.summary}</p>
            </div>
          )}

          {/* Report a Problem — shown for buyers on active paid orders */}
          {canDispute && !hasDispute && !ret?.case && (
            <button
              onClick={() => setShowDispute(true)}
              style={{
                width: '100%', padding: '13px',
                borderRadius: 16,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: 'rgba(255,255,255,0.45)',
                fontWeight: 600, fontSize: 14,
                cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              <RiAlertLine size={16} />
              Report a Problem
            </button>
          )}

          {hasDispute && !ret?.case && (
  <button onClick={openDisputeThread} style={{ width: '100%', padding: '13px', borderRadius: 16, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', color: '#F59E0B', fontWeight: 700, fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
    <RiAlertLine size={16} />
    View Dispute
  </button>
)}

        </div>
      </div>

      {confirmAsk === 'receipt' && (
        <ReleaseConfirmModal amount={order.total} sellerName={order.seller?.username ?? 'the seller'} busy={confirmingReceipt} onConfirm={handleConfirmReceipt} onClose={() => setConfirmAsk(null)} />
      )}
      {showReturn && ret?.eligibility && <ReturnModal order={order} eligibility={ret.eligibility} onClose={() => setShowReturn(false)} onDone={(m) => { setShowReturn(false); showToast(m, 'success'); router.reload() }} />}
      {confirmAsk === 'cancel' && (
        <ConfirmModal title="Cancel this order?" message="Your payment will be refunded to your original payment method." danger
          confirmLabel="Cancel order" cancelLabel="Keep order" onConfirm={handleCancel} onClose={() => setConfirmAsk(null)} />
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 90, left: '50%', transform: 'translateX(-50%)',
          zIndex: 999, pointerEvents: 'none',
          background: toast.type === 'error' ? 'rgba(239,68,68,0.95)' : 'rgba(16,185,129,0.95)',
          backdropFilter: 'blur(12px)',
          color: '#fff', padding: '12px 20px', borderRadius: 999,
          fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
          boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
          animation: 'slideUp 0.2s ease',
        }}>
          {toast.msg}
        </div>
      )}

      {showDispute && <DisputeModal order={order} onClose={() => setShowDispute(false)} onSubmitted={() => router.reload()} />}
{disputeThread && <DisputeThread dispute={disputeThread} currentUserId={auth?.user?.id} onClose={() => setDisputeThread(null)} />}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes slideUp { from { opacity:0; transform: translateX(-50%) translateY(10px); } to { opacity:1; transform: translateX(-50%) translateY(0); } }
      `}</style>
    </>
  )
}

OrderShow.layout = page => <AppLayout>{page}</AppLayout>
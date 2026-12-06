import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext';

const STATUS_BADGE_TEXT = {
  pending_payment: 'Pending UPI Payment',
  payment_verification_pending: 'Verification Pending',
  confirmed: 'Payment Verified · Confirmed',
  preparing: 'Being Prepared',
  ready: 'Ready for Pickup',
  completed: 'Completed',
  rejected: 'Payment Rejected',
  cancelled: 'Cancelled',
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const copyWithFallback = async (text) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

export default function CanteenPaymentPage() {
  const { orderId } = useParams();
  const { fetchCanteenOrderById, submitOrderPayment, cancelCanteenOrder, showToast } = useApp();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedOrderCode, setCopiedOrderCode] = useState(false);
  const [upiLaunchFeedback, setUpiLaunchFeedback] = useState('');
  const intentTimerRef = useRef(null);

  const isMobileDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches;
    return Boolean(mobileUa || coarsePointer);
  }, []);

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const res = await fetchCanteenOrderById(orderId);
      if (res?.success && res?.data) {
        setOrder(res.data);
        setError('');
      } else {
        setError(res?.message || 'Unable to load canteen order.');
      }
      if (!silent) setLoading(false);
    },
    [fetchCanteenOrderById, orderId]
  );

  useEffect(() => {
    loadOrder(false);
  }, [loadOrder]);

  useEffect(() => {
    return () => {
      if (intentTimerRef.current) clearTimeout(intentTimerRef.current);
    };
  }, []);

  // Generate QR code dynamically from exact backend UPI URI
  useEffect(() => {
    let active = true;
    const upiUri = order?.payment?.upiUri;
    if (!upiUri) {
      setQrDataUrl('');
      return () => {
        active = false;
      };
    }

    QRCode.toDataURL(upiUri, {
      width: 280,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
      });

    return () => {
      active = false;
    };
  }, [order?.payment?.upiUri]);

  // Poll live order status while waiting for verification or payment completion
  useEffect(() => {
    if (!order) return undefined;
    if (!['pending_payment', 'payment_verification_pending', 'confirmed', 'preparing', 'ready'].includes(order.status)) {
      return undefined;
    }

    const timer = setInterval(() => {
      loadOrder(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [order?.status, loadOrder]);

  const handleCopyText = async (text, which) => {
    if (!text) return;
    const ok = await copyWithFallback(text);
    if (ok) {
      if (which === 'upi') {
        setCopiedUpi(true);
        setTimeout(() => setCopiedUpi(false), 2000);
      } else {
        setCopiedOrderCode(true);
        setTimeout(() => setCopiedOrderCode(false), 2000);
      }
      showToast('Copied to clipboard', 'success', 2000);
    } else {
      showToast('Copy failed — please copy manually', 'error');
    }
  };

  /**
   * Handles UPI intent launching cleanly:
   * - On mobile: triggers `upi://pay?...` and watches `visibilitychange`/`blur` to detect if no UPI app opened.
   * - On desktop: avoids broken protocol failures by explaining QR scan / manual UPI transfer first.
   */
  const handlePayNowClick = (e) => {
    const upiUri = order?.payment?.upiUri;
    if (!upiUri) {
      e.preventDefault();
      setUpiLaunchFeedback('UPI payment link is unavailable. Please refresh or contact canteen staff.');
      return;
    }

    if (!isMobileDevice) {
      e.preventDefault();
      setUpiLaunchFeedback(
        'Desktop browsers usually cannot open UPI apps directly. Please scan the QR code on the right with Google Pay, PhonePe, Paytm, or BHIM on your phone — or pay manually using the Canteen UPI ID.'
      );
      return;
    }

    setUpiLaunchFeedback('');
    if (intentTimerRef.current) clearTimeout(intentTimerRef.current);

    let appOpened = false;
    const markAppOpened = () => {
      if (document.visibilityState === 'hidden') {
        appOpened = true;
      }
    };
    const onBlur = () => {
      appOpened = true;
    };

    document.addEventListener('visibilitychange', markAppOpened);
    window.addEventListener('blur', onBlur);

    intentTimerRef.current = setTimeout(() => {
      document.removeEventListener('visibilitychange', markAppOpened);
      window.removeEventListener('blur', onBlur);
      if (!appOpened && document.visibilityState === 'visible') {
        setUpiLaunchFeedback(
          'No UPI app opened automatically. Please scan the QR code below or copy the Canteen UPI ID and pay the exact amount inside your UPI app.'
        );
      }
    }, 1500);
  };

  const handleCompletePaymentClick = async () => {
    if (!order || submitting || order.status !== 'pending_payment') return;
    setSubmitting(true);
    try {
      const res = await submitOrderPayment(order.id);
      if (res?.data) {
        setOrder(res.data);
      } else {
        await loadOrder(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order || cancelling || order.status !== 'pending_payment') return;
    setCancelling(true);
    try {
      const res = await cancelCanteenOrder(order.id);
      if (res?.data) {
        setOrder(res.data);
      }
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="view-section" style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
          Loading UPI payment details...
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="view-section" style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div className="card" style={{ padding: 36, textAlign: 'center' }}>
          <h2 style={{ marginTop: 0 }}>Order Not Available</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{error || 'Order could not be found.'}</p>
          <Link to="/canteen" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            Back to Campus Canteen
          </Link>
        </div>
      </div>
    );
  }

  const payment = order.payment || {};
  const hasUpiPayload = Boolean(payment.upiId && payment.upiUri);
  const isPendingPayment = order.status === 'pending_payment';
  const isVerificationPending = order.status === 'payment_verification_pending';
  const isVerifiedStage = ['confirmed', 'preparing', 'ready', 'completed'].includes(order.status);
  const isRejected = order.status === 'rejected';
  const isCancelled = order.status === 'cancelled';

  return (
    <div
      className="view-section"
      id="page-canteen-payment"
      style={{ maxWidth: 1080, margin: '0 auto', paddingBottom: 64 }}
    >
      <div className="canteen-page-header">
        <div>
          <Link
            to="/canteen"
            style={{ fontSize: 13, color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}
          >
            ← Back to Campus Canteen
          </Link>
          <h1 className="section-header" style={{ marginTop: 6, marginBottom: 4 }}>
            UPI Payment · {order.orderCode}
          </h1>
          <p className="page-subtitle" style={{ margin: 0 }}>
            Placed {formatDateTime(order.createdAt)}
          </p>
        </div>

        <span className={`order-status-pill order-status-${order.status}`}>
          {STATUS_BADGE_TEXT[order.status] || order.status}
        </span>
      </div>

      {!hasUpiPayload && isPendingPayment && (
        <div className="upi-warning-box" style={{ marginBottom: 16 }}>
          <strong>Server UPI Configuration Needed:</strong>{' '}
          {order.paymentConfigError ||
            'Canteen UPI details are not configured on the backend server (CANTEEN_UPI_ID / CANTEEN_UPI_NAME).'}
        </div>
      )}

      <div className="upi-payment-grid">
        {/* Left / Primary Details Column */}
        <div className="upi-details-card">
          <div className="upi-amount-banner">
            <div style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#cbd5e1' }}>
              Exact Amount Payable (INR)
            </div>
            <div style={{ fontSize: 34, fontWeight: 800, marginTop: 4 }}>
              ₹{Number(order.totalAmount || 0).toFixed(2)}
            </div>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13.5, color: '#e2e8f0' }}>
                Order Note / Reference: <strong>{order.orderCode}</strong>
              </span>
              <button
                type="button"
                onClick={() => handleCopyText(order.orderCode, 'code')}
                style={{
                  border: '1px solid rgba(255,255,255,0.28)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#fff',
                  borderRadius: 6,
                  padding: '3px 9px',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {copiedOrderCode ? 'Copied' : 'Copy Order No.'}
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 20, marginBottom: 16 }}>
            <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 16 }}>Canteen Merchant Details</h3>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2 }}>
                Payee Display Name
              </div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{payment.upiName || 'Not configured'}</div>
            </div>

            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Canteen UPI ID</div>
              <div className="upi-id-copy-box">
                <code style={{ fontSize: 14.5, fontWeight: 700, wordBreak: 'break-all' }}>
                  {payment.upiId || '—'}
                </code>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '6px 12px', fontSize: 12.5, whiteSpace: 'nowrap' }}
                  disabled={!payment.upiId}
                  onClick={() => handleCopyText(payment.upiId, 'upi')}
                >
                  {copiedUpi ? 'Copied ✓' : 'Copy UPI ID'}
                </button>
              </div>
            </div>
          </div>

          {isPendingPayment && (
            <div className="card" style={{ padding: 20, marginBottom: 16 }}>
              <div className="upi-mobile-priority">
                {hasUpiPayload && isMobileDevice && (
                  <a href={payment.upiUri} className="upi-pay-now-btn" onClick={handlePayNowClick}>
                    Pay ₹{Number(order.totalAmount || 0).toFixed(2)} Now via UPI App
                  </a>
                )}

                {hasUpiPayload && !isMobileDevice && (
                  <div className="upi-notice-box">
                    <strong>Paying from Desktop?</strong> Scan the QR code on the right using Google Pay, PhonePe,
                    Paytm, or BHIM on your mobile phone. Alternatively, pay ₹{Number(order.totalAmount || 0).toFixed(2)}{' '}
                    to <strong>{payment.upiId}</strong> manually.
                  </div>
                )}

                {upiLaunchFeedback && <div className="upi-warning-box">{upiLaunchFeedback}</div>}

                <div className="upi-notice-box">
                  <strong>Important Payment Instructions:</strong>
                  <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                    {isMobileDevice && (
                      <li>
                        Tap <strong>Pay Now</strong> above to launch your installed UPI app (GPay, PhonePe, Paytm,
                        BHIM) with the amount prefilled.
                      </li>
                    )}
                    <li>
                      Keep <strong>{order.orderCode}</strong> in your UPI payment note. It helps the canteen match your
                      payment manually — order confirmation happens only after canteen verification, not automatically.
                    </li>
                    <li>Once your payment succeeds, return here and tap &ldquo;I&apos;ve Completed Payment&rdquo;.</li>
                  </ul>
                </div>

                {hasUpiPayload && !isMobileDevice && (
                  <a
                    href={payment.upiUri}
                    className="btn btn-secondary"
                    style={{ width: '100%', textDecoration: 'none' }}
                    onClick={handlePayNowClick}
                  >
                    Open UPI App (Mobile Devices Only)
                  </a>
                )}

                <button
                  type="button"
                  className="btn btn-success"
                  style={{ width: '100%', padding: '13px 16px', fontSize: 15 }}
                  disabled={submitting}
                  onClick={handleCompletePaymentClick}
                >
                  {submitting ? 'Submitting Confirmation...' : "I've Completed Payment"}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ width: '100%' }}
                  disabled={cancelling}
                  onClick={handleCancelOrder}
                >
                  {cancelling ? 'Cancelling...' : 'Cancel Unpaid Order'}
                </button>
              </div>
            </div>
          )}

          {isVerificationPending && (
            <div className="card" style={{ padding: 20, marginBottom: 16, borderLeft: '4px solid #2563eb' }}>
              <h3 style={{ marginTop: 0, marginBottom: 8, fontSize: 16, color: '#2563eb' }}>
                Payment Confirmation Request Submitted
              </h3>
              <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.5 }}>
                Your payment confirmation request has been submitted. The canteen will verify your payment shortly.
              </p>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Submitted at: {formatDateTime(order.paymentRequestedAt)} · Status refreshes automatically every few
                seconds.
              </div>
            </div>
          )}

          {isVerifiedStage && (
            <div
              className="card"
              style={{ padding: 20, marginBottom: 16, borderLeft: '4px solid #059669', background: '#ecfdf5' }}
            >
              <h3 style={{ marginTop: 0, marginBottom: 8, fontSize: 17, color: '#065f46' }}>
                Payment Verified · Order {STATUS_BADGE_TEXT[order.status]}
              </h3>
              <p style={{ margin: '0 0 8px', fontSize: 14, color: '#047857' }}>
                Your UPI payment has been manually verified by the canteen staff.
              </p>
              <div style={{ fontSize: 12.5, color: '#065f46' }}>
                Verified at: {formatDateTime(order.paymentVerifiedAt)}
              </div>
            </div>
          )}

          {isRejected && (
            <div
              className="card"
              style={{ padding: 20, marginBottom: 16, borderLeft: '4px solid #dc2626', background: '#fef2f2' }}
            >
              <h3 style={{ marginTop: 0, marginBottom: 8, fontSize: 17, color: '#991b1b' }}>
                Payment Verification Rejected
              </h3>
              <p style={{ margin: '0 0 10px', fontSize: 14, color: '#7f1d1d' }}>
                {order.rejectionReason || 'The canteen could not verify this UPI payment.'}
              </p>
              <Link to="/canteen" className="btn btn-primary" style={{ textDecoration: 'none' }}>
                Return to Canteen Menu
              </Link>
            </div>
          )}

          {isCancelled && (
            <div className="card" style={{ padding: 20, marginBottom: 16, borderLeft: '4px solid #6b7280' }}>
              <h3 style={{ marginTop: 0, marginBottom: 8, fontSize: 16 }}>Order Cancelled</h3>
              <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--text-secondary)' }}>
                This order was cancelled before payment verification.
              </p>
              <Link to="/canteen" className="btn btn-primary" style={{ textDecoration: 'none' }}>
                Place a New Order
              </Link>
            </div>
          )}

          {/* Order Items Breakdown */}
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 15.5 }}>Items in Order {order.orderCode}</h3>
            <div className="order-card-items" style={{ borderTop: 'none', paddingTop: 0 }}>
              {(order.items || []).map((item) => (
                <div key={item.id || item.itemName} className="order-card-item-row" style={{ fontSize: 14 }}>
                  <span>
                    {item.itemName} × {item.quantity} (₹{Number(item.unitPrice).toFixed(2)})
                  </span>
                  <strong>₹{Number(item.subtotal ?? item.unitPrice * item.quantity).toFixed(2)}</strong>
                </div>
              ))}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 12,
                fontWeight: 800,
                fontSize: 16,
              }}
            >
              <span>Total</span>
              <span>₹{Number(order.totalAmount || 0).toFixed(2)} INR</span>
            </div>
          </div>
        </div>

        {/* Right / QR Code Card */}
        <div className="upi-qr-card">
          <h3 style={{ margin: 0, fontSize: 16 }}>
            {isMobileDevice ? 'Scan UPI QR Code (Alternative)' : 'Scan UPI QR Code to Pay'}
          </h3>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Scan with Google Pay, PhonePe, Paytm, or BHIM on your phone
          </div>

          {qrDataUrl ? (
            <div className="upi-qr-frame">
              <img src={qrDataUrl} alt={`UPI QR Code for Order ${order.orderCode}`} className="upi-qr-img" />
            </div>
          ) : (
            <div
              className="upi-qr-frame"
              style={{
                width: 248,
                height: 248,
                color: '#64748b',
                fontSize: 13,
              }}
            >
              {hasUpiPayload ? 'Generating QR Code...' : 'QR unavailable until UPI is configured'}
            </div>
          )}

          <div style={{ fontSize: 13.5, fontWeight: 700 }}>{payment.upiName || '—'}</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{payment.upiId || '—'}</div>
          <div style={{ fontSize: 14, fontWeight: 800 }}>
            Amount: ₹{Number(order.totalAmount || 0).toFixed(2)} · Ref: {order.orderCode}
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginTop: 4 }}
            onClick={() => loadOrder(false)}
          >
            ↻ Check Verification Status
          </button>
        </div>
      </div>
    </div>
  );
}

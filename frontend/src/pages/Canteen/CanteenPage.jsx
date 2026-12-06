import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';

const ORDER_STATUS_LABELS = {
  pending_payment: 'Pending Payment',
  payment_verification_pending: 'Verification Pending',
  confirmed: 'Payment Verified · Confirmed',
  preparing: 'Preparing',
  ready: 'Ready for Pickup',
  completed: 'Completed',
  rejected: 'Payment Rejected',
  cancelled: 'Cancelled',
  received: 'Received',
};

const formatDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const formatCategoryLabel = (cat) =>
  String(cat || '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

export default function CanteenPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    menu,
    menuLoading,
    cart,
    myOrders,
    ordersLoading,
    notifications,
    unreadNotificationsCount,
    selectedCategory,
    setSelectedCategory,
    addToCart,
    updateCartItemQuantity,
    removeFromCart,
    placeCanteenOrder,
    fetchMenu,
    fetchMyOrders,
    cancelCanteenOrder,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const [viewMode, setViewMode] = useState(() => (searchParams.get('tab') === 'orders' ? 'orders' : 'menu'));
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderNonce, setOrderNonce] = useState(() => `cc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

  // Ensure live UUID menu items are always fetched on mount
  useEffect(() => {
    fetchMenu();
  }, [fetchMenu]);

  // Sync tab query param when navigating via notification link
  useEffect(() => {
    if (searchParams.get('tab') === 'orders') {
      setViewMode('orders');
      fetchMyOrders();
    }
  }, [searchParams, fetchMyOrders]);

  // Live auto-refresh for My Orders without page reload
  useEffect(() => {
    if (viewMode !== 'orders') return undefined;
    const timer = setInterval(() => {
      fetchMyOrders();
    }, 8000);
    return () => clearInterval(timer);
  }, [viewMode, fetchMyOrders]);

  const categories = useMemo(() => {
    const seen = new Set();
    const list = [{ id: 'all', label: 'All Categories' }];
    for (const item of menu) {
      const cat = item?.category;
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push({ id: cat, label: formatCategoryLabel(cat) });
      }
    }
    return list;
  }, [menu]);

  const activeCategory = useMemo(() => {
    if (selectedCategory === 'all') return 'all';
    return categories.some((c) => c.id === selectedCategory) ? selectedCategory : 'all';
  }, [categories, selectedCategory]);

  const filteredMenu = activeCategory === 'all' ? menu : menu.filter((item) => item.category === activeCategory);

  const cartQtyMap = useMemo(() => {
    const map = new Map();
    for (const item of cart) {
      map.set(item.id, item.quantity || 1);
    }
    return map;
  }, [cart]);

  const totalAmount = cart.reduce(
    (sum, item) => sum + Number(item.p || item.price || 0) * Math.max(1, Number(item.quantity) || 1),
    0
  );
  const totalCount = cart.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0);

  const handlePlaceOrder = async () => {
    if (submittingOrder || cart.length === 0) return;
    setSubmittingOrder(true);
    try {
      const res = await placeCanteenOrder(orderNonce);
      if (res?.success && res?.data?.id) {
        setOrderNonce(`cc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
        navigate(`/canteen/pay/${res.data.id}`);
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSwitchTab = (mode) => {
    setViewMode(mode);
    if (mode === 'orders') {
      setSearchParams({ tab: 'orders' });
      fetchMyOrders();
    } else {
      setSearchParams({});
    }
  };

  const pendingActionCount = myOrders.filter((o) =>
    ['pending_payment', 'payment_verification_pending', 'confirmed', 'preparing', 'ready'].includes(o.status)
  ).length;

  return (
    <div className="view-section" id="page-canteen" style={{ maxWidth: 1180, margin: '0 auto', paddingBottom: 64 }}>
      <div className="canteen-page-header">
        <div>
          <h1 className="section-header" style={{ marginBottom: 4 }}>
            Campus Canteen
          </h1>
          <p className="page-subtitle" style={{ margin: 0 }}>
            Order freshly prepared campus food &amp; pay via UPI
          </p>
        </div>

        <div className="canteen-header-tabs">
          <button
            type="button"
            className={`btn ${viewMode === 'menu' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => handleSwitchTab('menu')}
          >
            🍽️ Menu &amp; Cart {totalCount > 0 ? `(${totalCount})` : ''}
          </button>
          <button
            type="button"
            className={`btn ${viewMode === 'orders' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => handleSwitchTab('orders')}
          >
            🧾 My Orders{' '}
            {pendingActionCount > 0 ? `(${pendingActionCount})` : myOrders.length > 0 ? `(${myOrders.length})` : ''}
          </button>
        </div>
      </div>

      {viewMode === 'menu' ? (
        <div className="canteen-grid">
          {/* Menu List */}
          <div>
            <div style={{ marginBottom: 16, maxWidth: 260 }}>
              <select
                className="form-select"
                value={activeCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter menu by category"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {menuLoading && menu.length === 0 ? (
              <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-secondary)' }}>
                Loading canteen menu...
              </div>
            ) : filteredMenu.length === 0 ? (
              <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-secondary)' }}>
                <p style={{ margin: '0 0 12px' }}>No menu items available right now.</p>
                <button type="button" className="btn btn-secondary" onClick={fetchMenu}>
                  ↻ Retry Loading Menu
                </button>
              </div>
            ) : (
              <div>
                {filteredMenu.map((item) => {
                  const unitPrice = Number(item.p ?? item.price ?? 0);
                  const qtyInCart = cartQtyMap.get(item.id) || 0;

                  return (
                    <div key={item.id} className="menu-item">
                      <div className="menu-item-left">
                        <div className="menu-item-icon">{item.icon || '🍽️'}</div>
                        <div className="menu-item-info">
                          <h4>{item.n || item.name}</h4>
                          <p style={{ textTransform: 'capitalize' }}>
                            {formatCategoryLabel(item.category)} · ₹{unitPrice.toFixed(2)}
                          </p>
                        </div>
                      </div>

                      {qtyInCart > 0 ? (
                        <div className="canteen-qty-controls">
                          <button
                            type="button"
                            className="canteen-qty-btn"
                            aria-label={`Decrease ${item.n || item.name}`}
                            onClick={() => updateCartItemQuantity(item.id, qtyInCart - 1)}
                          >
                            −
                          </button>
                          <span className="canteen-qty-val">{qtyInCart}</span>
                          <button
                            type="button"
                            className="canteen-qty-btn"
                            aria-label={`Increase ${item.n || item.name}`}
                            onClick={() => addToCart(item, 1)}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '7px 14px', fontSize: '12.5px' }}
                          onClick={() => addToCart(item, 1)}
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cart Box */}
          <div className="cart-box">
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 16px 0' }}>Your Order</h3>
            <div style={{ minHeight: 80 }}>
              {cart.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '24px 0',
                    color: 'var(--text-secondary)',
                    fontSize: '13.5px',
                  }}
                >
                  Your cart is empty. Add items from the menu.
                </div>
              ) : (
                cart.map((item) => {
                  const qty = Math.max(1, Number(item.quantity) || 1);
                  const unitPrice = Number(item.p ?? item.price ?? 0);
                  const lineTotal = (unitPrice * qty).toFixed(2);
                  return (
                    <div key={item.id} className="cart-item">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '13.5px' }}>{item.n || item.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          ₹{unitPrice.toFixed(2)} × {qty} = ₹{lineTotal}
                        </div>
                      </div>

                      <div className="canteen-qty-controls">
                        <button
                          type="button"
                          className="canteen-qty-btn"
                          onClick={() => updateCartItemQuantity(item.id, qty - 1)}
                          title="Decrease quantity"
                        >
                          −
                        </button>
                        <span className="canteen-qty-val">{qty}</span>
                        <button
                          type="button"
                          className="canteen-qty-btn"
                          onClick={() => updateCartItemQuantity(item.id, qty + 1)}
                          title="Increase quantity"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="remove-cart-btn"
                        onClick={() => removeFromCart(item.id)}
                        title="Remove item"
                      >
                        ✕
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--border)', marginTop: 16, paddingTop: 16 }}>
              <div className="cart-total-row">
                <span>Estimated Total</span>
                <span>₹{totalAmount.toFixed(2)}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                Final amount is verified from official menu prices when placing your order.
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{
                  width: '100%',
                  padding: 12,
                  marginTop: 14,
                  opacity: submittingOrder || cart.length === 0 ? 0.7 : 1,
                }}
                disabled={submittingOrder || cart.length === 0}
                onClick={handlePlaceOrder}
              >
                {submittingOrder ? 'Creating Order...' : 'Place Order & Pay via UPI'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div>
          {unreadNotificationsCount > 0 && (
            <div className="card" style={{ padding: '14px 16px', marginBottom: 16, borderLeft: '4px solid var(--primary)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
                <strong style={{ fontSize: 14 }}>Recent Order Notifications ({unreadNotificationsCount} unread)</strong>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={markAllNotificationsRead}
                >
                  Mark all read
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {notifications
                  .filter((n) => !n.isRead)
                  .slice(0, 5)
                  .map((notif) => (
                    <div
                      key={notif.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--surface-muted)',
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <strong>{notif.title}</strong> — {notif.message}
                      </div>
                      {notif.orderId && (
                        <Link
                          to={`/canteen/pay/${notif.orderId}`}
                          className="btn btn-secondary"
                          style={{ padding: '4px 10px', fontSize: 12, textDecoration: 'none' }}
                          onClick={() => markNotificationRead(notif.id)}
                        >
                          View
                        </Link>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              Track UPI payment verification and pickup status for your canteen orders.
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '7px 14px', fontSize: 13 }}
              onClick={fetchMyOrders}
              disabled={ordersLoading}
            >
              {ordersLoading ? 'Refreshing...' : '↻ Refresh Orders'}
            </button>
          </div>

          {myOrders.length === 0 ? (
            <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-secondary)' }}>
              You haven&apos;t placed any canteen orders yet.
            </div>
          ) : (
            <div className="orders-list-grid">
              {myOrders.map((order) => (
                <div key={order.id} className="order-card">
                  <div className="order-card-header">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 16 }}>
                        {order.orderCode || `CC${order.orderNumber}`}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {formatDateTime(order.createdAt)}
                      </div>
                    </div>
                    <span className={`order-status-pill order-status-${order.status}`}>
                      {ORDER_STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>

                  <div className="order-card-items">
                    {(order.items || []).map((item) => (
                      <div key={item.id || `${order.id}-${item.itemName}`} className="order-card-item-row">
                        <span>
                          {item.itemName} × {item.quantity}
                        </span>
                        <span>₹{Number(item.subtotal ?? item.unitPrice * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15 }}>
                    <span>Total Paid / Payable</span>
                    <span>₹{Number(order.totalAmount || 0).toFixed(2)}</span>
                  </div>

                  {order.status === 'payment_verification_pending' && (
                    <div className="upi-notice-box">
                      Your payment confirmation request has been submitted. The canteen will verify your payment
                      shortly.
                    </div>
                  )}

                  {order.status === 'confirmed' && (
                    <div
                      style={{
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                        color: '#065f46',
                        borderRadius: 10,
                        padding: '10px 12px',
                        fontSize: 13,
                      }}
                    >
                      Payment verified by canteen! Your order is confirmed for preparation.
                    </div>
                  )}

                  {order.status === 'rejected' && (
                    <div
                      style={{
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#991b1b',
                        borderRadius: 10,
                        padding: '10px 12px',
                        fontSize: 13,
                      }}
                    >
                      <strong>Payment Rejected:</strong>{' '}
                      {order.rejectionReason ||
                        'Payment could not be verified. Please contact the canteen counter.'}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 'auto', flexWrap: 'wrap' }}>
                    {order.status === 'pending_payment' && (
                      <>
                        <Link
                          to={`/canteen/pay/${order.id}`}
                          className="btn btn-primary"
                          style={{ flex: 1, textAlign: 'center', textDecoration: 'none' }}
                        >
                          Pay via UPI
                        </Link>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => cancelCanteenOrder(order.id)}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {order.status !== 'pending_payment' && (
                      <Link
                        to={`/canteen/pay/${order.id}`}
                        className="btn btn-secondary"
                        style={{ flex: 1, textAlign: 'center', textDecoration: 'none' }}
                      >
                        View Payment &amp; Status
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

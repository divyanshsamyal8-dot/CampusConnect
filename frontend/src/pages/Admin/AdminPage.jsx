import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import '../../styles/posts.css';

export default function AdminPage() {
  const {
    currentUser,
    adminGetOverview,
    menu,
    fetchMenu,
    adminAddCanteenItem,
    adminUpdateCanteenItem,
    adminDeleteCanteenItem,
    adminGetOrders,
    adminConfirmOrderPayment,
    adminRejectOrderPayment,
    adminUpdateOrderStatus,
    events,
    fetchEvents,
    adminAddEvent,
    adminUpdateEvent,
    adminDeleteEvent,
    announcements,
    fetchAnnouncements,
    adminAddAnnouncement,
    adminUpdateAnnouncement,
    adminDeleteAnnouncement,
    posts,
  } = useApp();

  const [activeTab, setActiveTab] = useState('overview');
  const [telemetry, setTelemetry] = useState(null);
  const [loading, setLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState({ text: '', type: '' });

  // Canteen orders & UPI verification state
  const [orders, setOrders] = useState([]);
  const [ordersSummary, setOrdersSummary] = useState({ pending_verification: 0, active_kitchen: 0, total_orders: 0 });
  const [ordersFilter, setOrdersFilter] = useState('all');
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [processingOrderId, setProcessingOrderId] = useState(null);
  const [rejectingOrderId, setRejectingOrderId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  // Canteen form state
  const [canteenForm, setCanteenForm] = useState({
    name: '',
    category: 'snacks',
    price: '',
    image_url: '🥪',
    description: '',
    is_available: true,
  });
  const [editingCanteenId, setEditingCanteenId] = useState(null);
  const [showCanteenModal, setShowCanteenModal] = useState(false);

  // Events form state
  const [eventForm, setEventForm] = useState({
    title: '',
    date: '',
    location: '',
    category: 'Technical',
    description: '',
    is_published: true,
  });
  const [editingEventId, setEditingEventId] = useState(null);
  const [showEventModal, setShowEventModal] = useState(false);

  // Announcements form state
  const [annForm, setAnnForm] = useState({
    title: '',
    content: '',
    sender: 'Campus Administration',
    priority: 'Medium',
    category: 'General',
    is_published: true,
  });
  const [editingAnnId, setEditingAnnId] = useState(null);
  const [showAnnModal, setShowAnnModal] = useState(false);

  // Auto-clear notification
  const showAlert = (text, type = 'success') => {
    setAlertMsg({ text, type });
    setTimeout(() => setAlertMsg({ text: '', type: '' }), 4000);
  };

  const loadAdminOrders = async (statusFilter = ordersFilter) => {
    setOrdersLoading(true);
    const res = await adminGetOrders(statusFilter);
    setOrdersLoading(false);
    if (res?.success) {
      setOrders(res.data || []);
      if (res.summary) setOrdersSummary(res.summary);
    } else if (res?.message) {
      showAlert(res.message, 'error');
    }
  };

  // Fetch telemetry & pending orders
  useEffect(() => {
    if (activeTab === 'overview') {
      adminGetOverview().then((res) => {
        if (res?.success) setTelemetry(res.data);
      });
    }
    if (activeTab === 'orders' || activeTab === 'overview') {
      loadAdminOrders(ordersFilter);
    }
  }, [activeTab]);

  const handleConfirmOrderPayment = async (order) => {
    setProcessingOrderId(order.id);
    const res = await adminConfirmOrderPayment(order.id);
    setProcessingOrderId(null);
    if (res?.success) {
      const emailMsg = res.emailNotification?.sent
        ? ' Admin email sent.'
        : res.emailNotification?.reason
        ? ` (${res.emailNotification.reason})`
        : '';
      showAlert(`${res.message}${emailMsg}`);
      loadAdminOrders(ordersFilter);
      adminGetOverview().then((ov) => ov?.success && setTelemetry(ov.data));
    } else {
      showAlert(res?.message || 'Could not confirm payment', 'error');
    }
  };

  const handleRejectOrderPayment = async (orderId) => {
    setProcessingOrderId(orderId);
    const res = await adminRejectOrderPayment(orderId, rejectReason.trim() || undefined);
    setProcessingOrderId(null);
    if (res?.success) {
      showAlert(res.message);
      setRejectingOrderId(null);
      setRejectReason('');
      loadAdminOrders(ordersFilter);
      adminGetOverview().then((ov) => ov?.success && setTelemetry(ov.data));
    } else {
      showAlert(res?.message || 'Could not reject payment', 'error');
    }
  };

  const handleAdvanceOrderStatus = async (orderId, nextStatus) => {
    setProcessingOrderId(orderId);
    const res = await adminUpdateOrderStatus(orderId, nextStatus);
    setProcessingOrderId(null);
    if (res?.success) {
      showAlert(res.message);
      loadAdminOrders(ordersFilter);
    } else {
      showAlert(res?.message || 'Failed to update order status', 'error');
    }
  };

  /* ========================================================
     CANTEEN HANDLERS
  ======================================================== */
  const handleSaveCanteenItem = async (e) => {
    e.preventDefault();
    if (!canteenForm.name || !canteenForm.price) {
      showAlert('Name and Price are required.', 'error');
      return;
    }

    setLoading(true);
    let res;
    if (editingCanteenId) {
      res = await adminUpdateCanteenItem(editingCanteenId, canteenForm);
    } else {
      res = await adminAddCanteenItem(canteenForm);
    }
    setLoading(false);

    if (res.success) {
      showAlert(editingCanteenId ? 'Item updated successfully!' : 'Food item added to Canteen menu!');
      setShowCanteenModal(false);
      setEditingCanteenId(null);
      setCanteenForm({ name: '', category: 'snacks', price: '', image_url: '🥪', description: '', is_available: true });
    } else {
      showAlert(res.message || 'Action failed', 'error');
    }
  };

  const handleToggleCanteenAvailability = async (item) => {
    const newStatus = !item.is_available;
    const res = await adminUpdateCanteenItem(item.id, { is_available: newStatus });
    if (res.success) {
      showAlert(`"${item.name || item.n}" is now ${newStatus ? 'Available' : 'Disabled'}.`);
    } else {
      showAlert(res.message || 'Failed to toggle availability', 'error');
    }
  };

  const handleDeleteCanteenItem = async (item) => {
    if (window.confirm(`Permanently delete "${item.name || item.n}" from the canteen menu?`)) {
      const res = await adminDeleteCanteenItem(item.id);
      if (res.success) {
        showAlert('Item removed from canteen.');
      } else {
        showAlert(res.message || 'Failed to delete item', 'error');
      }
    }
  };

  /* ========================================================
     EVENTS HANDLERS
  ======================================================== */
  const handleSaveEvent = async (e) => {
    e.preventDefault();
    if (!eventForm.title || !eventForm.date || !eventForm.location) {
      showAlert('Title, date, and location are required.', 'error');
      return;
    }

    setLoading(true);
    let res;
    if (editingEventId) {
      res = await adminUpdateEvent(editingEventId, eventForm);
    } else {
      res = await adminAddEvent(eventForm);
    }
    setLoading(false);

    if (res.success) {
      showAlert(editingEventId ? 'Event updated!' : 'New campus event published!');
      setShowEventModal(false);
      setEditingEventId(null);
      setEventForm({ title: '', date: '', location: '', category: 'Technical', description: '', is_published: true });
    } else {
      showAlert(res.message || 'Action failed', 'error');
    }
  };

  const handleToggleEventPublish = async (event) => {
    const newStatus = !event.is_published;
    const res = await adminUpdateEvent(event.id, { is_published: newStatus });
    if (res.success) {
      showAlert(`Event is now ${newStatus ? 'Published to students' : 'Hidden from students'}.`);
    } else {
      showAlert(res.message || 'Failed to update event', 'error');
    }
  };

  const handleDeleteEvent = async (event) => {
    if (window.confirm(`Permanently delete event "${event.title}"?`)) {
      const res = await adminDeleteEvent(event.id);
      if (res.success) {
        showAlert('Event deleted.');
      } else {
        showAlert(res.message || 'Failed to delete event', 'error');
      }
    }
  };

  /* ========================================================
     ANNOUNCEMENTS HANDLERS
  ======================================================== */
  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    if (!annForm.title || !annForm.content) {
      showAlert('Title and content are required.', 'error');
      return;
    }

    setLoading(true);
    let res;
    if (editingAnnId) {
      res = await adminUpdateAnnouncement(editingAnnId, annForm);
    } else {
      res = await adminAddAnnouncement(annForm);
    }
    setLoading(false);

    if (res.success) {
      showAlert(editingAnnId ? 'Announcement updated!' : 'Announcement published to student dashboards!');
      setShowAnnModal(false);
      setEditingAnnId(null);
      setAnnForm({ title: '', content: '', sender: 'Campus Administration', priority: 'Medium', category: 'General', is_published: true });
    } else {
      showAlert(res.message || 'Action failed', 'error');
    }
  };

  const handleToggleAnnPublish = async (ann) => {
    const newStatus = !ann.is_published;
    const res = await adminUpdateAnnouncement(ann.id, { is_published: newStatus });
    if (res.success) {
      showAlert(`Announcement is now ${newStatus ? 'Published' : 'Hidden'}.`);
    } else {
      showAlert(res.message || 'Failed to update announcement', 'error');
    }
  };

  const handleDeleteAnnouncement = async (ann) => {
    if (window.confirm(`Permanently delete announcement "${ann.title}"?`)) {
      const res = await adminDeleteAnnouncement(ann.id);
      if (res.success) {
        showAlert('Announcement deleted.');
      } else {
        showAlert(res.message || 'Failed to delete announcement', 'error');
      }
    }
  };

  return (
    <div className="view-section admin-dashboard-page" style={{ maxWidth: '1100px', margin: '0 auto', paddingBottom: '60px' }}>
      {/* Top Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 className="section-header" style={{ margin: 0 }}>Central Admin Control Panel</h1>
            <span style={{ background: 'var(--primary)', color: '#fff', fontSize: '11px', fontWeight: 800, padding: '4px 10px', borderRadius: '12px' }}>
              ADMIN PRIVILEGES ACTIVE
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', margin: '4px 0 0 0', fontSize: '14px' }}>
            Logged in as <strong>{currentUser?.email}</strong> (Role: {currentUser?.role || 'admin'})
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={() => { fetchMenu(); fetchEvents(); fetchAnnouncements(); loadAdminOrders(ordersFilter); showAlert('Refreshed data from PostgreSQL!'); }}
            className="btn btn-secondary"
            style={{ fontSize: '13px', padding: '8px 16px' }}
          >
            🔄 Sync Database
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {alertMsg.text && (
        <div
          style={{
            padding: '12px 18px',
            marginBottom: '20px',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 500,
            background: alertMsg.type === 'error' ? 'var(--danger-soft)' : 'var(--success-soft)',
            color: alertMsg.type === 'error' ? 'var(--danger)' : 'var(--success)',
            border: `1px solid ${alertMsg.type === 'error' ? '#F87171' : '#86EFAC'}`,
          }}
        >
          {alertMsg.type === 'error' ? '⚠️ ' : '✓ '} {alertMsg.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '2px solid var(--border)',
          marginBottom: '25px',
          overflowX: 'auto',
          paddingBottom: '2px',
        }}
      >
        {[
          { id: 'overview', label: '📊 Overview & Telemetry' },
          {
            id: 'orders',
            label: `🧾 Orders & Payments (${telemetry?.pendingVerificationCount ?? ordersSummary.pending_verification ?? 0} Pending)`,
          },
          { id: 'canteen', label: `🍽️ Canteen (${menu.length})` },
          { id: 'events', label: `📅 Events (${events.length})` },
          { id: 'announcements', label: `📢 Announcements (${announcements.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '10px 20px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: activeTab === tab.id ? 700 : 500,
              color: activeTab === tab.id ? 'var(--primary)' : 'var(--text-secondary)',
              borderBottom: activeTab === tab.id ? '3px solid var(--primary)' : '3px solid transparent',
              transition: 'all 0.15s ease',
              whiteSpace: 'nowrap',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ========================================================
          TAB 1: OVERVIEW
      ======================================================== */}
      {activeTab === 'overview' && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '28px' }}>
            <div
              className="card"
              style={{ borderLeft: '4px solid #d97706', margin: 0, padding: '20px', cursor: 'pointer' }}
              onClick={() => setActiveTab('orders')}
            >
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-secondary)', fontWeight: 700 }}>
                Pending Payment Verification
              </div>
              <div style={{ fontSize: '32px', fontWeight: 800, color: '#d97706', marginTop: '6px' }}>
                {telemetry?.pendingVerificationCount ?? ordersSummary.pending_verification ?? 0}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Click to verify UPI orders →
              </div>
            </div>

            <div className="card" style={{ borderLeft: '4px solid #2563EB', margin: 0, padding: '20px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-secondary)', fontWeight: 700 }}>
                Canteen Food Items
              </div>
              <div style={{ fontSize: '32px', fontWeight: 800, color: '#2563EB', marginTop: '6px' }}>
                {telemetry?.canteenCount ?? menu.length}
              </div>
              <div style={{ fontSize: '12px', color: '#10B981', marginTop: '4px' }}>Active in PostgreSQL</div>
            </div>

            <div className="card" style={{ borderLeft: '4px solid var(--primary)', margin: 0, padding: '20px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-secondary)', fontWeight: 700 }}>
                Campus Events
              </div>
              <div style={{ fontSize: '32px', fontWeight: 800, color: 'var(--primary)', marginTop: '6px' }}>
                {telemetry?.eventsCount ?? events.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>Live student listings</div>
            </div>

            <div className="card" style={{ borderLeft: '4px solid #0D9488', margin: 0, padding: '20px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-secondary)', fontWeight: 700 }}>
                Announcements
              </div>
              <div style={{ fontSize: '32px', fontWeight: 800, color: '#0D9488', marginTop: '6px' }}>
                {telemetry?.announcementsCount ?? announcements.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>Official notifications</div>
            </div>

            <div className="card" style={{ borderLeft: '4px solid #EA580C', margin: 0, padding: '20px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text-secondary)', fontWeight: 700 }}>
                Global Posts
              </div>
              <div style={{ fontSize: '32px', fontWeight: 800, color: '#EA580C', marginTop: '6px' }}>
                {telemetry?.postsCount ?? posts.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>Community feed entries</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            <div className="card" style={{ padding: '24px' }}>
              <h3 style={{ marginTop: 0, marginBottom: '14px', fontSize: '17px', color: 'var(--text-primary)' }}>
                🚀 Quick Administrative Actions
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: 1.5, marginBottom: '18px' }}>
                Perform instant real-time modifications directly to the database:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button
                  className="btn btn-secondary"
                  style={{ textAlign: 'left', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  onClick={() => { setActiveTab('canteen'); setShowCanteenModal(true); setEditingCanteenId(null); }}
                >
                  <span>🍽️ <strong>Add New Canteen Item</strong></span>
                  <span style={{ color: 'var(--primary)' }}>+ Add Item →</span>
                </button>
                <button
                  className="btn btn-secondary"
                  style={{ textAlign: 'left', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  onClick={() => { setActiveTab('events'); setShowEventModal(true); setEditingEventId(null); }}
                >
                  <span>📅 <strong>Publish College Event</strong></span>
                  <span style={{ color: 'var(--primary)' }}>+ Add Event →</span>
                </button>
                <button
                  className="btn btn-secondary"
                  style={{ textAlign: 'left', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  onClick={() => { setActiveTab('announcements'); setShowAnnModal(true); setEditingAnnId(null); }}
                >
                  <span>📢 <strong>Broadcast Announcement</strong></span>
                  <span style={{ color: 'var(--primary)' }}>+ Broadcast →</span>
                </button>
              </div>
            </div>

            <div className="card" style={{ padding: '24px' }}>
              <h3 style={{ marginTop: 0, marginBottom: '14px', fontSize: '17px', color: 'var(--text-primary)' }}>
                🛡️ Security & Role Architecture
              </h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <li style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Admin Identity:</span>
                  <strong>campusconnect@mietjammu.in</strong>
                </li>
                <li style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Backend Auth Enforcement:</span>
                  <span style={{ color: '#10B981', fontWeight: 700 }}>requireAdmin Middleware</span>
                </li>
                <li style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Student Route Protection:</span>
                  <span style={{ color: '#10B981', fontWeight: 700 }}>403 Forbidden Blocked</span>
                </li>
                <li style={{ padding: '8px 0', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Database Layer:</span>
                  <span>Supabase PostgreSQL pooler</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 1B: CANTEEN ORDERS & MANUAL UPI VERIFICATION
      ======================================================== */}
      {activeTab === 'orders' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px' }}>Canteen UPI Payment Verification &amp; Orders</h2>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                Verify UPI payments manually against your bank/UPI app before confirming kitchen orders.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <select
                className="clean-outlined-select"
                value={ordersFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setOrdersFilter(val);
                  loadAdminOrders(val);
                }}
              >
                <option value="all">All Orders</option>
                <option value="payment_verification_pending">Pending Payment Verification</option>
                <option value="confirmed">Confirmed</option>
                <option value="preparing">Preparing</option>
                <option value="ready">Ready</option>
                <option value="completed">Completed</option>
                <option value="pending_payment">Pending Payment (Not Submitted)</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => loadAdminOrders(ordersFilter)}
                disabled={ordersLoading}
              >
                {ordersLoading ? 'Loading...' : '↻ Refresh Orders'}
              </button>
            </div>
          </div>

          {/* Pending Payment Verification Highlight Section */}
          {orders.some((o) => o.status === 'payment_verification_pending') && (
            <div style={{ marginBottom: '26px' }}>
              <h3 style={{ fontSize: '15px', color: '#1e40af', marginBottom: '12px' }}>
                ⏳ Pending Payment Verification ({orders.filter((o) => o.status === 'payment_verification_pending').length})
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '14px' }}>
                {orders
                  .filter((o) => o.status === 'payment_verification_pending')
                  .map((order) => (
                    <div
                      key={order.id}
                      className="card"
                      style={{ margin: 0, padding: '18px', borderLeft: '4px solid #2563eb' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '16px' }}>{order.orderCode}</div>
                          <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                            {order.studentName} · Roll: <strong>{order.rollNumber}</strong>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                            ₹{Number(order.totalAmount || 0).toFixed(2)}
                          </div>
                          <span className="order-status-pill order-status-payment_verification_pending">
                            Verification Pending
                          </span>
                        </div>
                      </div>

                      <div className="order-card-items" style={{ marginTop: '10px', marginBottom: '10px' }}>
                        {(order.items || []).map((item) => (
                          <div key={item.id || item.itemName} className="order-card-item-row">
                            <span>
                              {item.itemName} × {item.quantity}
                            </span>
                            <span>₹{Number(item.subtotal ?? item.unitPrice * item.quantity).toFixed(2)}</span>
                          </div>
                        ))}
                      </div>

                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                        Ordered: {new Date(order.createdAt).toLocaleString('en-IN')}
                        {order.paymentRequestedAt && (
                          <> · Payment submitted: {new Date(order.paymentRequestedAt).toLocaleString('en-IN')}</>
                        )}
                      </div>

                      {rejectingOrderId === order.id ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <input
                            type="text"
                            className="clean-outlined-input"
                            placeholder="Reason for rejection (optional)"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                          />
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ flex: 1, background: '#dc2626', borderColor: '#dc2626' }}
                              disabled={processingOrderId === order.id}
                              onClick={() => handleRejectOrderPayment(order.id)}
                            >
                              {processingOrderId === order.id ? 'Rejecting...' : 'Confirm Reject'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => {
                                setRejectingOrderId(null);
                                setRejectReason('');
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ flex: 1, background: '#059669', borderColor: '#059669' }}
                            disabled={processingOrderId === order.id}
                            onClick={() => handleConfirmOrderPayment(order)}
                          >
                            {processingOrderId === order.id ? 'Confirming...' : '✓ Confirm Payment'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ color: '#dc2626', borderColor: '#fecaca' }}
                            disabled={processingOrderId === order.id}
                            onClick={() => {
                              setRejectingOrderId(order.id);
                              setRejectReason('');
                            }}
                          >
                            ✕ Reject Payment
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* All / Filtered Orders Table & Kitchen Lifecycle Controls */}
          <h3 style={{ fontSize: '15px', marginBottom: '12px' }}>All Canteen Orders ({orders.length})</h3>
          {orders.length === 0 ? (
            <div className="card" style={{ padding: '28px', textAlign: 'center', color: 'var(--text-secondary)' }}>
              No canteen orders match the current filter.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {orders.map((order) => (
                <div key={order.id} className="card" style={{ margin: 0, padding: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '15px' }}>{order.orderCode}</strong>
                        <span className={`order-status-pill order-status-${order.status}`}>{order.status}</span>
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          Payment: <strong>{order.paymentStatus}</strong>
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        {order.studentName} (Roll: {order.rollNumber}) ·{' '}
                        {(order.items || []).map((i) => `${i.itemName} × ${i.quantity}`).join(', ')}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '16px' }}>₹{Number(order.totalAmount || 0).toFixed(2)}</strong>

                      {order.status === 'confirmed' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: '12.5px' }}
                          disabled={processingOrderId === order.id}
                          onClick={() => handleAdvanceOrderStatus(order.id, 'preparing')}
                        >
                          Start Preparing
                        </button>
                      )}
                      {order.status === 'preparing' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: '12.5px', background: '#16a34a', borderColor: '#16a34a' }}
                          disabled={processingOrderId === order.id}
                          onClick={() => handleAdvanceOrderStatus(order.id, 'ready')}
                        >
                          Mark Ready
                        </button>
                      )}
                      {order.status === 'ready' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: '12.5px', background: '#059669', borderColor: '#059669' }}
                          disabled={processingOrderId === order.id}
                          onClick={() => handleAdvanceOrderStatus(order.id, 'completed')}
                        >
                          Complete Pickup
                        </button>
                      )}
                      {['confirmed', 'preparing', 'ready'].includes(order.status) && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '6px 10px', fontSize: '12px' }}
                          disabled={processingOrderId === order.id}
                          onClick={() => handleAdvanceOrderStatus(order.id, 'cancelled')}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          TAB 2: CANTEEN MANAGEMENT
      ======================================================== */}
      {activeTab === 'canteen' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--text-primary)' }}>Canteen Menu Inventory</h2>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                Changes made here immediately reflect on the student Canteen page.
              </p>
            </div>
            <button
              className="btn btn-primary"
              style={{ background: 'var(--primary)' }}
              onClick={() => {
                setCanteenForm({ name: '', category: 'snacks', price: '', image_url: '🥪', description: '', is_available: true });
                setEditingCanteenId(null);
                setShowCanteenModal(true);
              }}
            >
              + Add Food Item
            </button>
          </div>

          {/* Modal / Form Card */}
          {showCanteenModal && (
            <div className="card" style={{ marginBottom: '25px', border: '2px solid var(--primary)', background: 'var(--surface-muted)' }}>
              <h3 style={{ marginTop: 0, marginBottom: '16px', color: 'var(--primary)' }}>
                {editingCanteenId ? '✏️ Edit Food Item' : '➕ Add New Food Item'}
              </h3>
              <form onSubmit={handleSaveCanteenItem}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Item Name *</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. Masala Dosa"
                      value={canteenForm.name}
                      onChange={(e) => setCanteenForm({ ...canteenForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Price (₹) *</label>
                    <input
                      type="number"
                      step="1"
                      className="clean-outlined-input"
                      placeholder="e.g. 50"
                      value={canteenForm.price}
                      onChange={(e) => setCanteenForm({ ...canteenForm, price: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Category</label>
                    <select
                      className="clean-outlined-select"
                      value={canteenForm.category}
                      onChange={(e) => setCanteenForm({ ...canteenForm, category: e.target.value })}
                    >
                      <option value="drinks">Drinks</option>
                      <option value="snacks">Snacks</option>
                      <option value="meals">Meals</option>
                      <option value="desserts">Desserts</option>
                      <option value="combos">Combos</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Icon / Emoji</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. 🍛, 🍕, ☕"
                      value={canteenForm.image_url}
                      onChange={(e) => setCanteenForm({ ...canteenForm, image_url: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Description</label>
                  <input
                    type="text"
                    className="clean-outlined-input"
                    placeholder="Short description of ingredients or portion size..."
                    value={canteenForm.description}
                    onChange={(e) => setCanteenForm({ ...canteenForm, description: e.target.value })}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px' }}>
                  <input
                    type="checkbox"
                    id="is_available_chk"
                    checked={canteenForm.is_available}
                    onChange={(e) => setCanteenForm({ ...canteenForm, is_available: e.target.checked })}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="is_available_chk" style={{ fontSize: '14px', color: 'var(--text-primary)', cursor: 'pointer' }}>
                    Available for student orders immediately
                  </label>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: 'var(--primary)' }}>
                    {loading ? 'Saving...' : (editingCanteenId ? 'Save Changes' : 'Publish Item')}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowCanteenModal(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Items Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
            {menu.map((item) => (
              <div
                key={item.id}
                className="card"
                style={{
                  margin: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  opacity: item.is_available === false ? 0.65 : 1,
                  border: item.is_available === false ? '1px dashed var(--border)' : '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '32px' }}>{item.icon || item.image_url || '🍽️'}</span>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary)' }}>{item.name || item.n}</h4>
                      <span style={{ fontSize: '12px', textTransform: 'capitalize', color: 'var(--text-secondary)' }}>{item.category}</span>
                    </div>
                  </div>
                  <span style={{ fontSize: '18px', fontWeight: 800, color: '#10B981' }}>
                    ₹{item.price || item.p}
                  </span>
                </div>

                {item.description && (
                  <p style={{ margin: '4px 0 8px 0', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {item.description}
                  </p>
                )}

                <div style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    onClick={() => handleToggleCanteenAvailability(item)}
                    style={{
                      border: 'none',
                      background: item.is_available === false ? 'var(--danger-soft)' : 'var(--success-soft)',
                      color: item.is_available === false ? 'var(--danger)' : 'var(--success)',
                      padding: '4px 10px',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {item.is_available === false ? '✕ Disabled' : '✓ Available'}
                  </button>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      onClick={() => {
                        setCanteenForm({
                          name: item.name || item.n,
                          category: item.category,
                          price: item.price || item.p,
                          image_url: item.icon || item.image_url || '🍽️',
                          description: item.description || '',
                          is_available: item.is_available !== false,
                        });
                        setEditingCanteenId(item.id);
                        setShowCanteenModal(true);
                      }}
                    >
                      ✏️ Edit
                    </button>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '12px', color: '#EF4444' }}
                      onClick={() => handleDeleteCanteenItem(item)}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 3: EVENTS MANAGEMENT
      ======================================================== */}
      {activeTab === 'events' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--text-primary)' }}>Campus Events Management</h2>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                Add, edit, and publish events for student RSVPs.
              </p>
            </div>
            <button
              className="btn btn-primary"
              style={{ background: 'var(--primary)' }}
              onClick={() => {
                setEventForm({ title: '', date: '', location: '', category: 'Technical', description: '', is_published: true });
                setEditingEventId(null);
                setShowEventModal(true);
              }}
            >
              + Add College Event
            </button>
          </div>

          {/* Event Modal / Form */}
          {showEventModal && (
            <div className="card" style={{ marginBottom: '25px', border: '2px solid var(--primary)', background: 'var(--surface-muted)' }}>
              <h3 style={{ marginTop: 0, marginBottom: '16px', color: 'var(--primary)' }}>
                {editingEventId ? '✏️ Edit Event' : '➕ Add College Event'}
              </h3>
              <form onSubmit={handleSaveEvent}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Event Title *</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. AI & Robotics Symposium"
                      value={eventForm.title}
                      onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Date & Schedule *</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. Nov 15, 2026 • 2:00 PM"
                      value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Venue / Location *</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. Main Auditorium Hall 2"
                      value={eventForm.location}
                      onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Category</label>
                    <select
                      className="clean-outlined-select"
                      value={eventForm.category}
                      onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                    >
                      <option value="Technical">Technical</option>
                      <option value="Sports">Sports</option>
                      <option value="Cultural">Cultural</option>
                      <option value="Academic">Academic</option>
                      <option value="Career">Career</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Description</label>
                  <textarea
                    rows={3}
                    className="clean-outlined-input"
                    placeholder="Provide event details, prizes, eligibility, or agenda..."
                    value={eventForm.description}
                    onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px' }}>
                  <input
                    type="checkbox"
                    id="is_event_pub"
                    checked={eventForm.is_published}
                    onChange={(e) => setEventForm({ ...eventForm, is_published: e.target.checked })}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="is_event_pub" style={{ fontSize: '14px', color: 'var(--text-primary)', cursor: 'pointer' }}>
                    Publish to student Events feed immediately
                  </label>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: 'var(--primary)' }}>
                    {loading ? 'Saving...' : (editingEventId ? 'Save Changes' : 'Publish Event')}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowEventModal(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Events List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {events.map((event) => (
              <div key={event.id} className="card" style={{ margin: 0, padding: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <span className="tag tag-joined" style={{ fontSize: '11px', padding: '4px 10px' }}>
                        {event.category}
                      </span>
                      <button
                        onClick={() => handleToggleEventPublish(event)}
                        style={{
                          border: 'none',
                          background: event.is_published === false ? 'var(--danger-soft)' : 'var(--success-soft)',
                          color: event.is_published === false ? 'var(--danger)' : 'var(--success)',
                          padding: '3px 8px',
                          borderRadius: '10px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {event.is_published === false ? 'Draft / Hidden' : '✓ Published'}
                      </button>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>📍 {event.location}</span>
                    </div>
                    <h3 style={{ margin: '4px 0 8px 0', fontSize: '18px', color: 'var(--text-primary)' }}>{event.title}</h3>
                    <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {event.description}
                    </p>
                  </div>

                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      📅 {event.date}
                    </span>
                    <span style={{ fontSize: '12px', color: '#10B981', fontWeight: 600 }}>
                      👥 {event.attendees || 0} RSVPs
                    </span>
                    <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '4px' }}>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '12px' }}
                        onClick={() => {
                          setEventForm({
                            title: event.title,
                            date: event.date,
                            location: event.location,
                            category: event.category || 'Technical',
                            description: event.description || '',
                            is_published: event.is_published !== false,
                          });
                          setEditingEventId(event.id);
                          setShowEventModal(true);
                        }}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '12px', color: '#EF4444' }}
                        onClick={() => handleDeleteEvent(event)}
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 4: ANNOUNCEMENTS MANAGEMENT
      ======================================================== */}
      {activeTab === 'announcements' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '20px', color: 'var(--text-primary)' }}>Official Announcements</h2>
              <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                Broadcast notices directly to student dashboards.
              </p>
            </div>
            <button
              className="btn btn-primary"
              style={{ background: 'var(--primary)' }}
              onClick={() => {
                setAnnForm({ title: '', content: '', sender: 'Campus Administration', priority: 'Medium', category: 'General', is_published: true });
                setEditingAnnId(null);
                setShowAnnModal(true);
              }}
            >
              + Broadcast Announcement
            </button>
          </div>

          {/* Announcement Modal / Form */}
          {showAnnModal && (
            <div className="card" style={{ marginBottom: '25px', border: '2px solid var(--primary)', background: 'var(--surface-muted)' }}>
              <h3 style={{ marginTop: 0, marginBottom: '16px', color: 'var(--primary)' }}>
                {editingAnnId ? '✏️ Edit Announcement' : '➕ Broadcast New Announcement'}
              </h3>
              <form onSubmit={handleSaveAnnouncement}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Announcement Title *</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. End Semester Exam Registration Open"
                      value={annForm.title}
                      onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Issuing Authority</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. Office of the Registrar"
                      value={annForm.sender}
                      onChange={(e) => setAnnForm({ ...annForm, sender: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Priority Level</label>
                    <select
                      className="clean-outlined-select"
                      value={annForm.priority}
                      onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}
                    >
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Category</label>
                    <input
                      type="text"
                      className="clean-outlined-input"
                      placeholder="e.g. Academics, Library, Hostel"
                      value={annForm.category}
                      onChange={(e) => setAnnForm({ ...annForm, category: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>Notice Content *</label>
                  <textarea
                    rows={4}
                    className="clean-outlined-input"
                    placeholder="Full announcement text, instructions, and dates..."
                    value={annForm.content}
                    onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                    required
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px' }}>
                  <input
                    type="checkbox"
                    id="is_ann_pub"
                    checked={annForm.is_published}
                    onChange={(e) => setAnnForm({ ...annForm, is_published: e.target.checked })}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="is_ann_pub" style={{ fontSize: '14px', color: 'var(--text-primary)', cursor: 'pointer' }}>
                    Publish to student announcements dashboard immediately
                  </label>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: 'var(--primary)' }}>
                    {loading ? 'Saving...' : (editingAnnId ? 'Save Changes' : 'Publish Announcement')}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowAnnModal(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Announcements List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="card"
                style={{
                  margin: 0,
                  padding: '20px',
                  borderLeft: `4px solid ${ann.priority === 'High' ? '#EF4444' : ann.priority === 'Medium' ? '#F59E0B' : '#10B981'}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span
                        className="tag"
                        style={{
                          fontSize: '11px',
                          padding: '3px 8px',
                          color: '#fff',
                          background: ann.priority === 'High' ? '#EF4444' : ann.priority === 'Medium' ? '#F59E0B' : '#10B981',
                        }}
                      >
                        {ann.priority} Priority
                      </span>
                      <button
                        onClick={() => handleToggleAnnPublish(ann)}
                        style={{
                          border: 'none',
                          background: ann.is_published === false ? 'var(--danger-soft)' : 'var(--success-soft)',
                          color: ann.is_published === false ? 'var(--danger)' : 'var(--success)',
                          padding: '3px 8px',
                          borderRadius: '10px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {ann.is_published === false ? 'Draft / Hidden' : '✓ Published'}
                      </button>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Issued by: <strong>{ann.sender}</strong></span>
                    </div>
                    <h3 style={{ margin: '4px 0 8px 0', fontSize: '18px', color: 'var(--text-primary)' }}>{ann.title}</h3>
                    <p style={{ margin: 0, fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {ann.content}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      onClick={() => {
                        setAnnForm({
                          title: ann.title,
                          content: ann.content,
                          sender: ann.sender || 'Campus Administration',
                          priority: ann.priority || 'Medium',
                          category: ann.category || 'General',
                          is_published: ann.is_published !== false,
                        });
                        setEditingAnnId(ann.id);
                        setShowAnnModal(true);
                      }}
                    >
                      ✏️ Edit
                    </button>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: '12px', color: '#EF4444' }}
                      onClick={() => handleDeleteAnnouncement(ann)}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

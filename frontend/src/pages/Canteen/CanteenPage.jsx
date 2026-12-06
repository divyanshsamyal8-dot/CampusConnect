import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import '../../styles/canteen.css';

export default function CanteenPage() {
  const {
    menu,
    cart,
    selectedCategory,
    setSelectedCategory,
    addToCart,
    removeFromCart,
    checkout,
  } = useApp();

  const [processing, setProcessing] = useState(false);

  const filteredMenu = menu.filter((item) => {
    if (selectedCategory === 'all') return true;
    return item.category === selectedCategory;
  });

  const cartTotal = cart.reduce((sum, item) => sum + (item.p || item.price || 0), 0);

  const handleCheckout = async () => {
    if (cart.length === 0 || processing) return;
    setProcessing(true);
    await checkout();
    setProcessing(false);
  };

  return (
    <div className="view-section" style={{ maxWidth: 1120, margin: '0 auto' }}>
      <h1 className="section-header">Campus Canteen</h1>
      <p className="page-subtitle">
        Browse today&apos;s fresh menu and place quick pickup orders between classes.
      </p>

      <div className="canteen-grid">
        {/* Menu Section */}
        <div className="card" style={{ marginBottom: 0 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '18px',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Today&apos;s Menu
            </h3>
            <select
              style={{ margin: 0, width: '165px' }}
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="all">All Categories</option>
              <option value="snacks">Snacks</option>
              <option value="meals">Meals</option>
              <option value="drinks">Drinks</option>
              <option value="desserts">Desserts</option>
              <option value="combos">Combos</option>
            </select>
          </div>

          <div id="menu-container">
            {filteredMenu.length > 0 ? (
              filteredMenu.map((item, idx) => (
                <div key={item.id ?? idx} className="menu-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div className="menu-item-icon">{item.icon || '🍽️'}</div>
                    <div>
                      <div className="menu-item-name">{item.name || item.n}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                        {item.category.charAt(0).toUpperCase() + item.category.slice(1)}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div className="menu-item-price">₹{item.price || item.p}</div>
                    <button className="add-to-cart" onClick={() => addToCart(item)}>
                      Add +
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <div className="empty-state-title">No items in this category</div>
              </div>
            )}
          </div>
        </div>

        {/* Cart Section */}
        <div className="card" style={{ borderTop: '4px solid var(--primary)', marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Your Order Cart
            </h3>
            <span className="badge-pill">{cart.length} items</span>
          </div>

          <div className="cart-items-container">
            {cart.length > 0 ? (
              cart.map((item, idx) => (
                <div key={idx} className="cart-item">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div className="menu-item-icon" style={{ width: 36, height: 36, fontSize: 18 }}>
                      {item.icon || '🍽️'}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)' }}>
                        {item.name || item.n}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{item.category}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--primary)' }}>₹{item.price || item.p}</div>
                    <button
                      className="remove-cart-btn"
                      onClick={() => removeFromCart(idx)}
                      title="Remove item"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state" style={{ padding: '32px 12px' }}>
                <div style={{ fontSize: '36px' }}>🛒</div>
                <div className="empty-state-title">Your cart is empty</div>
                <div className="empty-state-desc">Add food or drinks from the menu to place an order.</div>
              </div>
            )}
          </div>

          <hr style={{ margin: '18px 0', border: 0, borderTop: '1px solid var(--border)' }} />

          <div className="cart-total-row">
            <span>Total</span>
            <span style={{ color: 'var(--primary)' }}>₹{cartTotal}</span>
          </div>

          <button
            className="btn btn-primary"
            onClick={handleCheckout}
            disabled={cart.length === 0 || processing}
            style={{ width: '100%', marginTop: '18px', padding: '12px' }}
          >
            {processing ? 'Placing Order...' : 'Place Pickup Order'}
          </button>
        </div>
      </div>
    </div>
  );
}

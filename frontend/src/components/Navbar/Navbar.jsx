import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import Avatar from '../Common/Avatar';
import {
  SearchIcon,
  BellIcon,
  MenuIcon,
  UserIcon,
  SettingsIcon,
  SunIcon,
  MoonIcon,
  PanelLeftIcon,
  BookmarkIcon,
  LogOutIcon,
} from '../Icons/Icons';
import '../../styles/navbar.css';

export default function Navbar({ onToggleMobile, onToggleCollapse, sidebarCollapsed }) {
  const {
    theme,
    toggleTheme,
    currentUser,
    searchQuery,
    setSearchQuery,
    pendingRequestsCount,
    totalUnreadDMs,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useApp();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const dropdownRef = useRef(null);
  const notifRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  const totalNotifications = (pendingRequestsCount || 0) + (totalUnreadDMs || 0) + (unreadNotificationsCount || 0);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    if (val.trim() && location.pathname !== '/' && location.pathname !== '/feed') {
      navigate('/feed');
    }
  };

  return (
    <header className="main-header">
      <div className="header-left">
        <button
          className="mobile-toggle-btn"
          onClick={onToggleMobile}
          aria-label="Toggle navigation menu"
        >
          <MenuIcon size={20} />
        </button>

        <button
          className="sidebar-collapse-btn"
          onClick={onToggleCollapse}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <PanelLeftIcon size={19} />
        </button>

        <Link to="/" className="header-logo">
          <span className="logo-mark">CC</span>
          <span className="logo-text">
            Campus<span className="logo-text-accent">Connect</span>
          </span>
        </Link>
      </div>

      <div className="header-center">
        <div className="header-search-pill">
          <SearchIcon size={17} color="var(--text-secondary)" />
          <input
            type="text"
            className="header-search-input"
            placeholder="Search posts, tags, students, or topics..."
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          {searchQuery && (
            <button
              className="search-clear-btn"
              onClick={() => setSearchQuery('')}
              title="Clear search"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="header-right">
        {/* Theme Toggle */}
        <button
          className="header-icon-btn"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
        </button>

        {/* Notifications */}
        <div className="header-item-wrapper" ref={notifRef}>
          <button
            className="header-icon-btn"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
          >
            <BellIcon size={18} />
            {totalNotifications > 0 && <span className="notification-dot" />}
          </button>

          {notifOpen && (
            <div className="header-dropdown-menu notif-dropdown">
              <div className="dropdown-header">
                <strong>Notifications</strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {unreadNotificationsCount > 0 && (
                    <button
                      type="button"
                      className="notif-mark-all-btn"
                      onClick={markAllNotificationsRead}
                    >
                      Mark all read
                    </button>
                  )}
                  <span className="badge-pill">{totalNotifications} new</span>
                </div>
              </div>
              <div className="dropdown-body" style={{ maxHeight: 360, overflowY: 'auto' }}>
                {totalUnreadDMs > 0 && (
                  <div
                    className="dropdown-item clickable"
                    onClick={() => {
                      navigate('/messages');
                      setNotifOpen(false);
                    }}
                  >
                    <span className="notif-indicator-orange" />
                    <div>
                      <div className="dropdown-item-title">
                        {totalUnreadDMs} Unread Message{totalUnreadDMs !== 1 ? 's' : ''}
                      </div>
                      <div className="dropdown-item-desc">Open Messages to reply</div>
                    </div>
                  </div>
                )}

                {pendingRequestsCount > 0 && (
                  <div
                    className="dropdown-item clickable"
                    onClick={() => {
                      navigate('/friends');
                      setNotifOpen(false);
                    }}
                  >
                    <span className="notif-indicator-orange" />
                    <div>
                      <div className="dropdown-item-title">
                        {pendingRequestsCount} Friend Request{pendingRequestsCount !== 1 ? 's' : ''}
                      </div>
                      <div className="dropdown-item-desc">Review requests in Friends</div>
                    </div>
                  </div>
                )}

                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`dropdown-item clickable ${!notif.isRead ? 'notif-unread' : ''}`}
                    onClick={() => {
                      if (!notif.isRead) markNotificationRead(notif.id);
                      setNotifOpen(false);
                      if (notif.orderId) {
                        navigate(`/canteen/pay/${notif.orderId}`);
                      } else {
                        navigate('/canteen?tab=orders');
                      }
                    }}
                  >
                    <span
                      className="notif-indicator-orange"
                      style={{
                        opacity: notif.isRead ? 0.25 : 1,
                        background:
                          notif.type === 'canteen_payment_rejected'
                            ? 'var(--danger)'
                            : notif.type === 'canteen_payment_verified'
                            ? 'var(--success)'
                            : 'var(--primary)',
                      }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="dropdown-item-title" style={{ fontWeight: notif.isRead ? 500 : 700 }}>
                        {notif.title}
                      </div>
                      <div className="dropdown-item-desc">{notif.message}</div>
                    </div>
                  </div>
                ))}

                {totalNotifications === 0 && notifications.length === 0 && (
                  <div className="dropdown-empty">All caught up! No new notifications.</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Dropdown */}
        <div className="header-item-wrapper" ref={dropdownRef}>
          <button
            className="header-avatar-btn"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-label="User menu"
          >
            <Avatar
              src={currentUser.avatarUrl}
              name={currentUser.name}
              color={currentUser.avatarColor}
              size={30}
            />
            <span className="header-user-name">{currentUser.name || 'Student'}</span>
          </button>

          {dropdownOpen && (
            <div className="header-dropdown-menu user-dropdown">
              <div className="dropdown-header user-info-header">
                <div className="user-dropdown-name">
                  <span>{currentUser.name || 'Student'}</span>
                  {currentUser.role === 'admin' && (
                    <span className="badge-pill">ADMIN</span>
                  )}
                </div>
                <div className="user-dropdown-roll">
                  {currentUser.rollNumber || 'Roll not set'}
                </div>
              </div>
              <div className="dropdown-body">
                <div
                  className="dropdown-item clickable"
                  onClick={() => {
                    navigate('/profile');
                    setDropdownOpen(false);
                  }}
                >
                  <UserIcon size={16} color="var(--text-secondary)" />
                  <span>My Profile</span>
                </div>
                <div
                  className="dropdown-item clickable"
                  onClick={() => {
                    navigate('/saved');
                    setDropdownOpen(false);
                  }}
                >
                  <BookmarkIcon size={16} color="var(--text-secondary)" />
                  <span>Saved Posts</span>
                </div>
                {currentUser.role === 'admin' && (
                  <div
                    className="dropdown-item clickable"
                    style={{ color: 'var(--primary)', fontWeight: 600 }}
                    onClick={() => {
                      navigate('/admin');
                      setDropdownOpen(false);
                    }}
                  >
                    <SettingsIcon size={16} color="var(--primary)" />
                    <span>Admin Control Panel</span>
                  </div>
                )}
                <div
                  className="dropdown-item clickable"
                  style={{ borderTop: '1px solid var(--border)', color: 'var(--danger)', marginTop: '4px' }}
                  onClick={async () => {
                    setDropdownOpen(false);
                    await logout();
                    navigate('/login');
                  }}
                >
                  <LogOutIcon size={16} color="var(--danger)" />
                  <span>Sign Out</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

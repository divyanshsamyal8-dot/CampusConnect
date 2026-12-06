import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import Avatar from '../Common/Avatar';
import NotificationBadge from '../Notification/NotificationBadge';
import {
  HomeIcon,
  CompassIcon,
  GlobeIcon,
  MessageSquareIcon,
  UsersIcon,
  AnnouncementIcon,
  CalendarIcon,
  BookmarkIcon,
  UtensilsIcon,
  ShieldIcon,
  HelpCircleIcon,
  SettingsIcon,
} from '../Icons/Icons';
import '../../styles/sidebar.css';

export default function Sidebar({ mobileOpen, onCloseMobile, collapsed }) {
  const {
    currentUser,
    isAdmin,
    pendingRequestsCount,
    totalUnreadDMs,
    unreadNotificationsCount,
  } = useApp();

  const location = useLocation();
  const handleNavClick = () => {
    if (onCloseMobile) onCloseMobile();
  };

  const isMessagesActive =
    location.pathname.startsWith('/messages') || location.pathname.startsWith('/chat');

  return (
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''} ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-nav-container">
        {/* Community & Social */}
        <div className="nav-group">
          <div className="sidebar-section-label">{collapsed ? 'SOC' : 'Community'}</div>

          <NavLink
            to="/"
            end
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Home"
          >
            <HomeIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Home</span>
          </NavLink>

          <NavLink
            to="/feed"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Campus Feed"
          >
            <CompassIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Campus Feed</span>
          </NavLink>

          <NavLink
            to="/communities"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Communities"
          >
            <GlobeIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Communities</span>
          </NavLink>

          <NavLink
            to="/messages"
            className={() => `sidebar-link ${isMessagesActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Messages"
          >
            <MessageSquareIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Messages</span>
            <NotificationBadge count={totalUnreadDMs} />
          </NavLink>

          <NavLink
            to="/friends"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Friends"
          >
            <UsersIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Friends</span>
            <NotificationBadge count={pendingRequestsCount} />
          </NavLink>

          <NavLink
            to="/saved"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Saved Posts"
          >
            <BookmarkIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Saved Posts</span>
          </NavLink>
        </div>

        {/* Campus Life & Services */}
        <div className="nav-group resources-group">
          <div className="sidebar-section-label">{collapsed ? 'CMP' : 'Campus Life'}</div>

          <NavLink
            to="/announcements"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Announcements"
          >
            <AnnouncementIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Announcements</span>
          </NavLink>

          <NavLink
            to="/events"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Events"
          >
            <CalendarIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Events</span>
          </NavLink>

          <NavLink
            to="/questions"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Q&A"
          >
            <HelpCircleIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Q&amp;A</span>
          </NavLink>

          <NavLink
            to="/canteen"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Canteen"
          >
            <UtensilsIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Canteen</span>
            <NotificationBadge count={unreadNotificationsCount} />
          </NavLink>

          <NavLink
            to="/support"
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
            onClick={handleNavClick}
            title="Support Desk"
          >
            <ShieldIcon size={18} className="sidebar-icon" />
            <span className="sidebar-label">Support Desk</span>
          </NavLink>

          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              onClick={handleNavClick}
              title="Admin Portal"
            >
              <SettingsIcon size={18} className="sidebar-icon" />
              <span className="sidebar-label">Admin Portal</span>
            </NavLink>
          )}
        </div>
      </div>

      <div className="sidebar-bottom">
        <NavLink
          to="/profile"
          className="sidebar-user-card"
          onClick={handleNavClick}
          title={currentUser.name || 'My Profile'}
        >
          <Avatar
            src={currentUser.avatarUrl}
            name={currentUser.name}
            color={currentUser.avatarColor}
            size={34}
          />
          <div className="sidebar-user-details">
            <div className="sidebar-user-name">{currentUser.name || 'Student'}</div>
            <div className="sidebar-user-meta">
              {currentUser.rollNumber || 'View Profile'}
            </div>
          </div>
        </NavLink>
      </div>
    </aside>
  );
}

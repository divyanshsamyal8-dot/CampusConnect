import React, { useState, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { useApp } from './context/AppContext';
import Sidebar from './components/Sidebar/Sidebar';
import Navbar from './components/Navbar/Navbar';
import ProtectedRoute from './components/Auth/ProtectedRoute';
import ToastContainer from './components/Common/ToastContainer';

// Pages
import HomePage from './pages/Home/HomePage';
import FeedPage from './pages/Feed/FeedPage';
import SavedPostsPage from './pages/Saved/SavedPostsPage';
import CommunitiesPage from './pages/Communities/CommunitiesPage';
import ChatPage from './pages/Chat/ChatPage';
import FriendsPage from './pages/Friends/FriendsPage';
import CanteenPage from './pages/Canteen/CanteenPage';
import CanteenPaymentPage from './pages/Canteen/CanteenPaymentPage';
import ReportProblemPage from './pages/ReportProblem/ReportProblemPage';
import QuestionsPage from './pages/Questions/QuestionsPage';
import EventsPage from './pages/Events/EventsPage';
import AnnouncementsPage from './pages/Announcements/AnnouncementsPage';
import ProfilePage from './pages/Profile/ProfilePage';
import AdminPage from './pages/Admin/AdminPage';
import LoginPage from './pages/Auth/LoginPage';
import SignupPage from './pages/Auth/SignupPage';

// Styles
import './styles/global.css';
import './styles/sidebar.css';
import './styles/navbar.css';
import './styles/posts.css';
import './styles/comments.css';
import './styles/communities.css';
import './styles/chat.css';
import './styles/canteen.css';
import './styles/friends.css';
import './styles/support.css';
import './styles/responsive.css';

export default function App() {
  const { authLoading } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('campusConnectSidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();

  useEffect(() => {
    try {
      localStorage.setItem('campusConnectSidebarCollapsed', String(sidebarCollapsed));
    } catch (_) {}
  }, [sidebarCollapsed]);

  if (authLoading) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          width: '100vw',
          backgroundColor: 'var(--bg)',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="logo-mark" style={{ width: 44, height: 44, fontSize: 18, marginBottom: 14 }}>
          CC
        </div>
        <div style={{ fontWeight: 600, fontSize: '14.5px' }}>Loading Campus Connect...</div>
      </div>
    );
  }

  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup';

  if (isAuthPage) {
    return (
      <>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Routes>
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="app-container">
      <Navbar
        onToggleMobile={() => setMobileOpen((prev) => !prev)}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        sidebarCollapsed={sidebarCollapsed}
      />

      <div className="app-body">
        {mobileOpen && (
          <div
            className="mobile-backdrop"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        )}
        <Sidebar
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          collapsed={sidebarCollapsed}
        />

        <main>
          <Routes>
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/feed"
              element={
                <ProtectedRoute>
                  <FeedPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/saved"
              element={
                <ProtectedRoute>
                  <SavedPostsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/communities"
              element={
                <ProtectedRoute>
                  <CommunitiesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <ChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chat"
              element={
                <ProtectedRoute>
                  <ChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/friends"
              element={
                <ProtectedRoute>
                  <FriendsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/canteen"
              element={
                <ProtectedRoute>
                  <CanteenPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/canteen/pay/:orderId"
              element={
                <ProtectedRoute>
                  <CanteenPaymentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/support"
              element={
                <ProtectedRoute>
                  <ReportProblemPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/questions"
              element={
                <ProtectedRoute>
                  <QuestionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events"
              element={
                <ProtectedRoute>
                  <EventsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/announcements"
              element={
                <ProtectedRoute>
                  <AnnouncementsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute adminOnly={true}>
                  <AdminPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="*"
              element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </main>
      </div>
      <ToastContainer />
    </div>
  );
}

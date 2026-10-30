import React from 'react';
import { Navigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';

export default function ProtectedRoute({ children, adminOnly = false }) {
  const { session, authLoading, currentUser } = useApp();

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
          backgroundColor: '#F9F9FB',
          color: '#71717A',
          fontFamily: 'Inter, sans-serif',
        }}
      >
        <div style={{ fontSize: '32px', marginBottom: '16px' }}>⏳</div>
        <div style={{ fontWeight: 600, fontSize: '15px' }}>Loading CampusConnect...</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && currentUser?.role !== 'admin') {
    return (
      <div className="view-section" style={{ maxWidth: '600px', margin: '60px auto' }}>
        <div className="card" style={{ textAlign: 'center', padding: '40px 24px', borderTop: '4px solid #EF4444' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, color: '#18181B', marginBottom: '8px' }}>
            Access Restricted
          </h2>
          <p style={{ color: '#71717A', fontSize: '15px', lineHeight: 1.6, marginBottom: '24px' }}>
            The Central Admin Control Panel requires authorized administrative credentials.
            Your account (<strong>{currentUser?.email || 'Student'}</strong>) is registered as a student.
          </p>
          <a
            href="/"
            className="btn btn-primary"
            style={{ display: 'inline-block', textDecoration: 'none', padding: '10px 24px' }}
          >
            ← Return to Campus Feed
          </a>
        </div>
      </div>
    );
  }

  return children;
}

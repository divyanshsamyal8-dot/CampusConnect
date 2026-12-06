import React from 'react';
import { Navigate, Link } from 'react-router-dom';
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

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && currentUser?.role !== 'admin') {
    return (
      <div className="view-section" style={{ maxWidth: '580px', margin: '48px auto' }}>
        <div className="card" style={{ textAlign: 'center', padding: '40px 24px', borderTop: '4px solid var(--danger)' }}>
          <div style={{ fontSize: '42px', marginBottom: '12px' }}>🔒</div>
          <h2 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
            Access Restricted
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14.5px', lineHeight: 1.6, marginBottom: '22px' }}>
            The Admin Control Panel requires authorized administrative credentials.
            Your account (<strong>{currentUser?.email || 'Student'}</strong>) is signed in as a student.
          </p>
          <Link to="/" className="btn btn-primary">
            ← Return to Home
          </Link>
        </div>
      </div>
    );
  }

  return children;
}

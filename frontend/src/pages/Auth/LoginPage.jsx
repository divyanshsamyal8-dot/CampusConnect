import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { SunIcon, MoonIcon } from '../../components/Icons/Icons';
import '../../styles/auth.css';

export default function LoginPage() {
  const { session, login, theme, toggleTheme } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (session) {
      navigate('/', { replace: true });
    }
  }, [session, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.endsWith('@mietjammu.in')) {
      setError('Please use your official college email address (@mietjammu.in).');
      return;
    }

    if (!password) {
      setError('Password is required.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: loginError } = await login(cleanEmail, password);
      if (loginError) {
        setError(loginError.message || 'Invalid email or password. Please try again.');
      } else if (data?.session) {
        navigate('/', { replace: true });
      } else {
        setError('Login failed to establish a session. Please check your credentials.');
      }
    } catch (err) {
      setError(err.message || 'Failed to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <button
        type="button"
        className="header-icon-btn auth-theme-toggle"
        onClick={toggleTheme}
        aria-label="Toggle theme"
      >
        {theme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
      </button>

      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo">
            <span className="logo-mark">CC</span>
            <span>
              Campus<span className="logo-text-accent">Connect</span>
            </span>
          </div>
          <h1 className="auth-title">Welcome Back</h1>
          <p className="auth-subtitle">Sign in to your MIET student community account</p>
        </div>

        {error && <div className="auth-alert auth-alert-error">{error}</div>}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="login-email">
              College Email
            </label>
            <div className="auth-input-wrapper">
              <input
                id="login-email"
                type="email"
                className="auth-input"
                placeholder="rollnumber@mietjammu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <span className="auth-hint">Must end with @mietjammu.in</span>
          </div>

          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="login-password">
              Password
            </label>
            <div className="auth-input-wrapper">
              <input
                id="login-password"
                type="password"
                className="auth-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          </div>

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="auth-footer">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="auth-link">
            Create an account
          </Link>
        </div>

        <div className="auth-badge-notice">
          🔒 College-exclusive portal for MIET Jammu
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { validateRollNumber } from '../../utils/helpers';
import { SunIcon, MoonIcon } from '../../components/Icons/Icons';
import '../../styles/auth.css';

export default function SignupPage() {
  const { session, signup, theme, toggleTheme } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (session) {
      navigate('/', { replace: true });
    }
  }, [session, navigate]);

  const isRollValid = rollNumber ? validateRollNumber(rollNumber) : false;

  const handleRollChange = (val) => {
    setRollNumber(val.toUpperCase().trim());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!fullName.trim() || fullName.trim().length < 2) {
      setError('Please enter your full name (minimum 2 characters).');
      return;
    }

    const cleanRoll = rollNumber.trim().toUpperCase();
    if (!validateRollNumber(cleanRoll)) {
      setError('Invalid roll number format. Format must be NNNNANANNN (e.g. 2025A7R025).');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.endsWith('@mietjammu.in')) {
      setError('Registration is strictly restricted to @mietjammu.in email addresses.');
      return;
    }

    const passwordComplexity =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]).{6,}$/;
    if (!passwordComplexity.test(password)) {
      setError(
        'Password must be at least 6 characters and include an uppercase letter, lowercase letter, number, and special character (e.g. Campus@2025).'
      );
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const result = await signup({
        fullName: fullName.trim(),
        rollNumber: cleanRoll,
        email: cleanEmail,
        password,
      });

      if (result.error) {
        setError(result.error.message || 'Failed to create account. Please try again.');
      } else {
        setSuccess('Account created successfully! Entering campus...');
        setTimeout(() => {
          navigate('/', { replace: true });
        }, 500);
      }
    } catch (err) {
      setError(err.message || 'Signup failed. Please try again.');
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
          <h1 className="auth-title">Create Student Account</h1>
          <p className="auth-subtitle">Join the exclusive MIET campus network</p>
        </div>

        {error && <div className="auth-alert auth-alert-error">{error}</div>}
        {success && <div className="auth-alert auth-alert-success">{success}</div>}

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="signup-name">
              Full Name
            </label>
            <div className="auth-input-wrapper">
              <input
                id="signup-name"
                type="text"
                className="auth-input"
                placeholder="e.g. Alex Johnson"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="signup-roll">
              Institutional Roll Number
            </label>
            <div className="auth-input-wrapper">
              <input
                id="signup-roll"
                type="text"
                className={`auth-input ${rollNumber ? (isRollValid ? 'is-valid' : 'is-invalid') : ''}`}
                placeholder="2025A7R025"
                maxLength={10}
                value={rollNumber}
                onChange={(e) => handleRollChange(e.target.value)}
                required
              />
            </div>
            <span className="auth-hint">Format: NNNNANANNN (e.g. 2025A7R025)</span>
          </div>

          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="signup-email">
              College Email (@mietjammu.in)
            </label>
            <div className="auth-input-wrapper">
              <input
                id="signup-email"
                type="email"
                className="auth-input"
                placeholder="2025a7r025@mietjammu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <span className="auth-hint">Only @mietjammu.in addresses are accepted</span>
          </div>

          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="signup-password">
              Password
            </label>
            <div className="auth-input-wrapper">
              <input
                id="signup-password"
                type="password"
                className="auth-input"
                placeholder="e.g. Campus@2025"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <span className="auth-hint">Min. 6 chars with uppercase, lowercase, number &amp; symbol</span>
          </div>

          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="signup-confirm-password">
              Confirm Password
            </label>
            <div className="auth-input-wrapper">
              <input
                id="signup-confirm-password"
                type="password"
                className="auth-input"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
          </div>

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'Creating Account...' : 'Complete Registration'}
          </button>
        </form>

        <div className="auth-footer">
          Already registered?{' '}
          <Link to="/login" className="auth-link">
            Sign In
          </Link>
        </div>

        <div className="auth-badge-notice">
          🔒 Verification enforced for Model Institute of Engineering and Technology
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { ShieldIcon } from '../../components/Icons/Icons';
import '../../styles/support.css';

export default function ReportProblemPage() {
  const { API_URL, session, showToast } = useApp();
  const [issueText, setIssueText] = useState('');
  const [issueType, setIssueType] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [myTickets, setMyTickets] = useState([]);

  const fetchMyTickets = useCallback(async () => {
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/support/mine`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setMyTickets(data.data);
      }
    } catch (_) {}
  }, [API_URL, session]);

  useEffect(() => {
    fetchMyTickets();
  }, [fetchMyTickets]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!issueText.trim() || !issueType) {
      showToast('Please select an issue type and describe your concern.', 'error');
      return;
    }

    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to submit a report.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/support`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          text: issueText.trim(),
          issueType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to submit report');
      }

      showToast(data.message || 'Confidential report submitted.', 'success', 5000);
      setIssueText('');
      setIssueType('');
      await fetchMyTickets();
    } catch (err) {
      showToast(err.message || 'Could not submit report.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="view-section" style={{ maxWidth: 820, margin: '0 auto' }}>
      <h1 className="section-header">Confidential Support Desk</h1>
      <p className="page-subtitle">
        Private, secure channel for reporting campus issues, academic concerns, or requesting student support.
      </p>

      <div className="card support-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '18px' }}>
          <div className="support-header-icon">
            <ShieldIcon size={24} />
          </div>
          <div>
            <div className="support-title">Private Support Channel</div>
            <div className="support-subtitle">
              Your report is stored securely and only visible to authorized campus support staff.
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <textarea
            value={issueText}
            onChange={(e) => setIssueText(e.target.value)}
            placeholder="Describe your issue privately..."
            rows={5}
            disabled={isSubmitting}
          />

          <div style={{ display: 'flex', gap: '12px', marginTop: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              style={{ margin: 0, width: '230px' }}
              disabled={isSubmitting}
            >
              <option value="">Select issue type...</option>
              <option value="bullying">Bullying / Harassment</option>
              <option value="emotional">Emotional Support</option>
              <option value="facility">Facility Issue</option>
              <option value="academic">Academic Concern</option>
              <option value="other">Other</option>
            </select>

            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              <ShieldIcon size={16} />
              <span>{isSubmitting ? 'Submitting...' : 'Submit Confidential Report'}</span>
            </button>
          </div>
        </form>
      </div>

      {myTickets.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0, marginBottom: 14, fontSize: 16 }}>
            Your Submitted Reports ({myTickets.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {myTickets.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span className="tag tag-orange" style={{ textTransform: 'capitalize' }}>
                    {t.issueType}
                  </span>
                  <span className="tag">{t.status}</span>
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                  {t.text}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                  Submitted {new Date(t.timestamp).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

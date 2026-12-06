import React from 'react';
import { useApp } from '../../context/AppContext';
import { CalendarIcon, UsersIcon } from '../Icons/Icons';

export default function EventCard({ event }) {
  const { toggleEventRegistration } = useApp();

  return (
    <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span className="tag tag-orange">{event.category}</span>
        <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <CalendarIcon size={14} />
          <span>{event.date}</span>
        </span>
      </div>

      <h3 style={{ margin: '2px 0', fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
        {event.title}
      </h3>

      <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span>📍</span>
        <span>{event.location}</span>
      </div>

      <p style={{ margin: '2px 0 8px 0', color: 'var(--text-secondary)', lineHeight: 1.55, fontSize: 13.5 }}>
        {event.description}
      </p>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 'auto',
          paddingTop: '14px',
          borderTop: '1px solid var(--border)',
        }}
      >
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <UsersIcon size={14} />
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>{event.attendees}</strong> attending
          </span>
        </span>

        <button
          className={`btn btn-sm ${event.registered ? 'btn-secondary' : 'btn-primary'}`}
          onClick={() => toggleEventRegistration(event.id)}
        >
          {event.registered ? '✓ Registered' : 'RSVP Now'}
        </button>
      </div>
    </div>
  );
}

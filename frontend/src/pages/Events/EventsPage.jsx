import React from 'react';
import { useApp } from '../../context/AppContext';
import EventCard from '../../components/EventCard/EventCard';
import { CalendarIcon } from '../../components/Icons/Icons';

export default function EventsPage() {
  const { events } = useApp();

  return (
    <div className="view-section" style={{ maxWidth: 1120, margin: '0 auto' }}>
      <h1 className="section-header">Campus Events</h1>
      <p className="page-subtitle">
        Discover and RSVP to upcoming university competitions, cultural festivals, sports matches, and workshops.
      </p>

      {events.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '18px' }}>
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      ) : (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <CalendarIcon size={24} />
          </div>
          <div className="empty-state-title">No upcoming events</div>
          <div className="empty-state-desc">Check back soon for new campus activities and workshops.</div>
        </div>
      )}
    </div>
  );
}

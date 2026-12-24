import type { EventSummary } from './event';

interface EventListProps {
  events: EventSummary[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function EventList({ events, selectedId, onSelect }: EventListProps) {
  return (
    <nav aria-label="Eventos">
      <ul className="event-list">
        {events.map((event) => (
          <li key={event.id}>
            <button
              type="button"
              aria-current={event.id === selectedId}
              onClick={() => onSelect(event.id)}
            >
              <strong>{event.name}</strong>
              <span>{event.venue}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

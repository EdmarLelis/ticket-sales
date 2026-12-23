import { useEffect, useState } from 'react';
import { fetchEvents, type EventSummary } from './events-api';

type EventListState =
  { status: 'loading' } | { status: 'failed' } | { status: 'loaded'; events: EventSummary[] };

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' });

export function EventList() {
  const [state, setState] = useState<EventListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    fetchEvents(controller.signal)
      .then((events) => setState({ status: 'loaded', events }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'failed' });
        }
      });

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt(attempt + 1);
  }

  if (state.status === 'loading') {
    return <p role="status">Carregando eventos...</p>;
  }

  if (state.status === 'failed') {
    return (
      <div role="alert">
        <p>Não foi possível carregar os eventos.</p>
        <button type="button" onClick={retry}>
          Tentar de novo
        </button>
      </div>
    );
  }

  if (state.events.length === 0) {
    return <p>Nenhum evento cadastrado</p>;
  }

  return (
    <ul className="event-list">
      {state.events.map((event) => (
        <li key={event.id}>
          <h2>{event.name}</h2>
          <p>{event.venue}</p>
          <time dateTime={event.startsAt}>{dateFormatter.format(new Date(event.startsAt))}</time>
        </li>
      ))}
    </ul>
  );
}

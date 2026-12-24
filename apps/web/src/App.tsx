import { useState } from 'react';
import { useApiData } from './api/use-api-data';
import { LoadError } from './components/LoadError';
import { BatchSalesPanel } from './features/batches/BatchSalesPanel';
import type { EventSummary } from './features/events/event';
import { EventList } from './features/events/EventList';

export function App() {
  return (
    <main>
      <h1>Ticket Sales</h1>
      <EventSales />
    </main>
  );
}

function EventSales() {
  const { loaded, isLoading, reload } = useApiData<EventSummary[]>('/api/events');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!loaded) {
    return isLoading ? (
      <p role="status">Carregando eventos...</p>
    ) : (
      <LoadError message="Não foi possível carregar os eventos." onRetry={reload} />
    );
  }

  const events = loaded.data;
  const selectedEvent = events.find((event) => event.id === selectedId) ?? events[0];

  if (!selectedEvent) {
    return <p>Nenhum evento cadastrado</p>;
  }

  return (
    <div className="event-sales">
      <EventList events={events} selectedId={selectedEvent.id} onSelect={setSelectedId} />
      <BatchSalesPanel key={selectedEvent.id} event={selectedEvent} />
    </div>
  );
}

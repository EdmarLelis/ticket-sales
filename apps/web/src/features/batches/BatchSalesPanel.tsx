import { useApiData } from '../../api/use-api-data';
import { LoadError } from '../../components/LoadError';
import { formatDateTime, formatTime } from '../../format';
import type { EventSummary } from '../events/event';
import { countSold, type Batch } from './batch';
import { BatchTicket } from './BatchTicket';

interface BatchSalesPanelProps {
  event: EventSummary;
}

export function BatchSalesPanel({ event }: BatchSalesPanelProps) {
  const { loaded, isLoading, hasFailed, reload } = useApiData<Batch[]>(
    `/api/events/${event.id}/batches`,
  );

  return (
    <section aria-labelledby="event-name">
      <h2 id="event-name">{event.name}</h2>
      <p className="muted">
        {event.venue}, {formatDateTime(event.startsAt)}
      </p>
      <div className="sales">
        {loaded ? (
          <>
            <BatchSales batches={loaded.data} now={loaded.loadedAt} />
            <div className="refresh">
              <button type="button" className="button" onClick={reload}>
                Atualizar
              </button>
              <span className="muted" role="status">
                {isLoading
                  ? 'Atualizando...'
                  : hasFailed
                    ? `Não foi possível atualizar. Números das ${formatTime(loaded.loadedAt)}`
                    : `Atualizado às ${formatTime(loaded.loadedAt)}`}
              </span>
            </div>
          </>
        ) : isLoading ? (
          <p role="status">Carregando lotes...</p>
        ) : (
          <LoadError message="Não foi possível carregar os lotes." onRetry={reload} />
        )}
      </div>
    </section>
  );
}

interface BatchSalesProps {
  batches: Batch[];
  now: Date;
}

function BatchSales({ batches, now }: BatchSalesProps) {
  if (batches.length === 0) {
    return <p>Nenhum lote cadastrado</p>;
  }

  const sold = batches.reduce((total, batch) => total + countSold(batch), 0);
  const quantity = batches.reduce((total, batch) => total + batch.quantity, 0);

  return (
    <>
      <p className="total">
        {sold} de {quantity} vendidos
      </p>
      <ul className="ticket-list">
        {batches.map((batch) => (
          <BatchTicket key={batch.id} batch={batch} now={now} />
        ))}
      </ul>
    </>
  );
}

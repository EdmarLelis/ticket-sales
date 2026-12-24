import { formatDateTime, formatPrice } from '../../format';
import { countSold, getSalesStatus, type Batch } from './batch';

interface BatchTicketProps {
  batch: Batch;
  now: Date;
}

export function BatchTicket({ batch, now }: BatchTicketProps) {
  const sold = countSold(batch);
  const status = getSalesStatus(batch, now);
  const statusLabels = {
    soldOut: 'Esgotado',
    notStarted: `Abre em ${formatDateTime(batch.salesStartAt)}`,
    ended: 'Encerrado',
    onSale: 'À venda',
  };

  return (
    <li className="ticket">
      <div className="ticket-body">
        <div className="ticket-heading">
          <h3>{batch.name}</h3>
          <span>{formatPrice(batch.priceInCents)}</span>
        </div>
        <div className="sold-bar" aria-hidden="true">
          <div style={{ width: `${(sold / batch.quantity) * 100}%` }} />
        </div>
        <p className="ticket-details">
          <span>
            {sold} de {batch.quantity} vendidos
          </span>
          <span className={`status status-${status}`}>{statusLabels[status]}</span>
        </p>
      </div>
      <p className="ticket-stub">
        <strong>{batch.available}</strong>
        {batch.available === 1 ? 'disponível' : 'disponíveis'}
      </p>
    </li>
  );
}

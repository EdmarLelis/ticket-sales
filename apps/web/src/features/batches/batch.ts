export interface Batch {
  id: string;
  name: string;
  priceInCents: number;
  quantity: number;
  available: number;
  salesStartAt: string;
  salesEndAt: string;
}

export type SalesStatus = 'soldOut' | 'notStarted' | 'ended' | 'onSale';

export function countSold(batch: Batch): number {
  return batch.quantity - batch.available;
}

export function getSalesStatus(batch: Batch, now: Date): SalesStatus {
  if (batch.available === 0) {
    return 'soldOut';
  }

  if (now < new Date(batch.salesStartAt)) {
    return 'notStarted';
  }

  if (now >= new Date(batch.salesEndAt)) {
    return 'ended';
  }

  return 'onSale';
}

export interface ExampleSale {
  buyerName: string;
  buyerEmail: string;
  quantity: number;
  daysAgo: number;
  cancelledDaysAgo?: number;
}

export interface ExampleBatch {
  name: string;
  priceInCents: number;
  quantity: number;
  salesStartInDays: number;
  salesEndInDays: number;
  sales: ExampleSale[];
}

export const EXAMPLE_EVENT_ID = '019b2f3c-7d1e-7a40-8f52-1c6e9a7b3d10';

export const exampleEvent = {
  name: 'Rock in Recife',
  venue: 'Classic Hall',
  startsInDays: 60,
};

export const exampleBatches: ExampleBatch[] = [
  {
    name: 'Early bird',
    priceInCents: 8000,
    quantity: 20,
    salesStartInDays: -30,
    salesEndInDays: 15,
    sales: [
      { buyerName: 'Ana Souza', buyerEmail: 'ana@example.com', quantity: 4, daysAgo: 29 },
      { buyerName: 'Bruno Lima', buyerEmail: 'bruno@example.com', quantity: 4, daysAgo: 26 },
      { buyerName: 'Carla Dias', buyerEmail: 'carla@example.com', quantity: 4, daysAgo: 21 },
      { buyerName: 'Diego Melo', buyerEmail: 'diego@example.com', quantity: 4, daysAgo: 16 },
      { buyerName: 'Elisa Rocha', buyerEmail: 'elisa@example.com', quantity: 4, daysAgo: 12 },
    ],
  },
  {
    name: 'Second batch',
    priceInCents: 12000,
    quantity: 100,
    salesStartInDays: -10,
    salesEndInDays: 30,
    sales: [
      { buyerName: 'Fabio Nunes', buyerEmail: 'fabio@example.com', quantity: 4, daysAgo: 9 },
      { buyerName: 'Gabi Castro', buyerEmail: 'gabi@example.com', quantity: 2, daysAgo: 8 },
      { buyerName: 'Hugo Alves', buyerEmail: 'hugo@example.com', quantity: 4, daysAgo: 7 },
      {
        buyerName: 'Iris Moura',
        buyerEmail: 'iris@example.com',
        quantity: 3,
        daysAgo: 6,
        cancelledDaysAgo: 5,
      },
      { buyerName: 'Joao Pires', buyerEmail: 'joao@example.com', quantity: 4, daysAgo: 5 },
      { buyerName: 'Karen Reis', buyerEmail: 'karen@example.com', quantity: 3, daysAgo: 4 },
      { buyerName: 'Gabi Castro', buyerEmail: 'gabi@example.com', quantity: 2, daysAgo: 3 },
      { buyerName: 'Lucas Teles', buyerEmail: 'lucas@example.com', quantity: 4, daysAgo: 2 },
      { buyerName: 'Marta Cunha', buyerEmail: 'marta@example.com', quantity: 3, daysAgo: 1 },
    ],
  },
  {
    name: 'Last batch',
    priceInCents: 16000,
    quantity: 200,
    salesStartInDays: 30,
    salesEndInDays: 59,
    sales: [],
  },
];

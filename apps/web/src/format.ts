const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'long',
  timeStyle: 'short',
});
const timeFormatter = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' });
const priceFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatDateTime(isoDate: string): string {
  return dateTimeFormatter.format(new Date(isoDate));
}

export function formatTime(date: Date): string {
  return timeFormatter.format(date);
}

export function formatPrice(priceInCents: number): string {
  return priceFormatter.format(priceInCents / 100);
}

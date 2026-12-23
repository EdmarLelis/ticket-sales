export interface EventSummary {
  id: string;
  name: string;
  venue: string;
  startsAt: string;
}

export async function fetchEvents(signal: AbortSignal): Promise<EventSummary[]> {
  const response = await fetch('/api/events', { signal });

  if (!response.ok) {
    throw new Error(`Failed to load events: ${response.status}`);
  }

  return (await response.json()) as EventSummary[];
}

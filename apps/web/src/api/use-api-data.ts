import { useEffect, useState } from 'react';

interface LoadedData<Data> {
  data: Data;
  loadedAt: Date;
}

async function fetchJson<Data>(path: string, signal: AbortSignal): Promise<Data> {
  const response = await fetch(path, { signal });

  if (!response.ok) {
    throw new Error(`Request to ${path} failed: ${response.status}`);
  }

  return (await response.json()) as Data;
}

export function useApiData<Data>(path: string) {
  const [loaded, setLoaded] = useState<LoadedData<Data> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const data = await fetchJson<Data>(path, controller.signal);
        setLoaded({ data, loadedAt: new Date() });
        setHasFailed(false);
        setIsLoading(false);
      } catch {
        if (!controller.signal.aborted) {
          setHasFailed(true);
          setIsLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [path, attempt]);

  function reload() {
    setIsLoading(true);
    setAttempt(attempt + 1);
  }

  return { loaded, isLoading, hasFailed, reload };
}

export type FetchFn = typeof fetch;

export interface FetchJsonOptions {
  timeoutMs: number;
  headers?: Record<string, string>;
  fetchFn?: FetchFn;
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  options: FetchJsonOptions
): Promise<T> {
  const fetchImpl = options.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...options.headers,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function roundCoord(value: number, decimals = 4): string {
  return value.toFixed(decimals);
}

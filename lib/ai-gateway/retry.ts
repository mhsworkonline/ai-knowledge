// Exponential backoff: 3 attempts, 1s -> 2s -> 4s.
// Only retries transient failures (429, 5xx, network errors).

export class ProviderHTTPError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ProviderHTTPError";
  }
}

function isRetryable(err: unknown): boolean {
  if (err instanceof ProviderHTTPError) {
    return err.status === 429 || err.status >= 500;
  }
  // fetch network failures (TypeError in undici)
  return err instanceof TypeError;
}

export async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isRetryable(err) || i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  throw lastError;
}

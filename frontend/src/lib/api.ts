/** One way of talking to the server, with one kind of error. */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const offline = () => new ApiError(0, 'offline', 'The server cannot be reached. Check your connection.');

export async function api<T = unknown>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw offline();
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data as T;
  const detail = data?.detail;
  if (detail?.code) throw new ApiError(response.status, detail.code, detail.message);
  // no answer of ours: a proxy or host in front could not reach the server
  if (response.ok || response.status >= 500) throw offline();
  throw new ApiError(response.status, 'server', 'Something went wrong. Try again.');
}

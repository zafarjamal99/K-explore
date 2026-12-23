export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '/api').replace(/\/$/, '');

export async function apiRequest<T>(path: string, options: Omit<RequestInit, 'body'> & { body?: unknown } = {}): Promise<T> {
  const { body, headers: initialHeaders, ...request } = options;
  const headers = new Headers(initialHeaders);
  headers.set('Accept', 'application/json');
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (request.method && !['GET', 'HEAD'].includes(request.method)) headers.set('X-CSRF-Protection', '1');
  const response = await fetch(apiBase + path, {
    ...request, headers, credentials: 'include', ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return undefined as T;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(response.status, 'The API is unavailable.');
  }

  const result = await response.json();
  if (!response.ok || result.success !== true) {
    throw new ApiError(response.status, result.error ?? 'The request could not be completed.');
  }
  return result;
}

export async function apiData<T>(path: string, options?: Parameters<typeof apiRequest>[1]): Promise<T> {
  return (await apiRequest<{ data: T }>(path, options)).data;
}

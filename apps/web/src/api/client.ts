/**
 * A small wrapper around fetch() for talking to the Lemmaboard server.
 * It sends and reads JSON and turns error answers into an ApiError with the
 * server's message, so screens can simply show `error.message`.
 */
import { noteReachable } from './connection.ts';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** True if the server could not be reached at all (offline, Wi-Fi down, server stopped). */
export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

/**
 * `<T>` makes this a "generic" function: the caller says what the answer looks like,
 * e.g. api<CurrentUser>('/api/v1/auth/me'), and TypeScript then knows the result's type.
 */
export async function api<T>(
  path: string,
  { method = 'GET', body }: RequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      // Send the login cookie; it only ever goes to our own server.
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    noteReachable(false);
    throw new ApiError(0, 'Lemmaboard cannot be reached. Check your connection and try again.');
  }
  noteReachable(true);

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, errorMessage(data, response.status));
  return data as T;
}

function errorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') {
    return data.message;
  }
  return `Something went wrong (error ${status}).`;
}

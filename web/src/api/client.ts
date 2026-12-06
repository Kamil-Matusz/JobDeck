export class ApiError extends Error {
  readonly status: number
  readonly detail: unknown
  readonly body: unknown

  constructor(status: number, detail: unknown, body?: unknown) {
    super(`API error ${status}`)
    this.status = status
    this.detail = detail
    this.body = body
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const json = !(init?.body instanceof FormData)
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { ...(json && { 'Content-Type': 'application/json' }), ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body?.detail ?? body, body)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export function isReauthError(error: unknown) {
  return error instanceof ApiError && error.detail === 'google_reauth_required'
}

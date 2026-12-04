/** Shape of every paginated list response (see `paginated` in lib/api.ts). */
export type Paginated<T> = { data: T[]; page: number; limit: number; total: number; totalPages: number }

export class ApiClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string[] | undefined>
  ) {
    super(message)
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiClientError(data.error ?? "Request failed", res.status, data.fieldErrors)
  return data as T
}

const withJsonBody = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body ?? {}),
})

export const apiGet = <T = unknown>(url: string) => request<T>(url)
export const apiPost = <T = unknown>(url: string, body?: unknown) => request<T>(url, withJsonBody("POST", body))
export const apiPatch = <T = unknown>(url: string, body?: unknown) => request<T>(url, withJsonBody("PATCH", body))
export const apiPut = <T = unknown>(url: string, body?: unknown) => request<T>(url, withJsonBody("PUT", body))

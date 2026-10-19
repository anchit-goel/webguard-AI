import type { ErrorEnvelope } from '@/types/api'

/** Normalized error thrown by every API call. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Array<Record<string, unknown>> | null
  constructor(status: number, code: string, message: string, details?: Array<Record<string, unknown>> | null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
  get isNetwork() {
    return this.status === 0
  }
}

/** Empty base = same-origin `/api` (Vite dev proxy / nginx). Trailing slashes are stripped. */
export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')

type TokenGetter = () => string | null
let getToken: TokenGetter = () => null
let onUnauthorized: () => void = () => {}

/** Wired up once by the auth store so the client has no import cycle with it. */
export function configureClient(opts: { getToken: TokenGetter; onUnauthorized: () => void }) {
  getToken = opts.getToken
  onUnauthorized = opts.onUnauthorized
}

export interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  signal?: AbortSignal
  /** Login must surface a 401 as "invalid credentials", not as an expired session. */
  skipUnauthorizedHandler?: boolean
}

export function buildUrl(path: string, query?: RequestOptions['query']): string {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  const qs = params.toString()
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'network_error', 'Cannot reach the WebGuard API. Is the backend running?')
  }
  if (!res.ok) {
    const error = await toApiError(res)
    if (res.status === 401 && !opts.skipUnauthorizedHandler) onUnauthorized()
    throw error
  }
  return res
}

/** Backend errors are `{error:{code,message,details?}}`; proxies/FastAPI may return other shapes. */
async function toApiError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as Partial<ErrorEnvelope> & { detail?: unknown }
    if (data?.error?.code) {
      return new ApiError(res.status, data.error.code, data.error.message, data.error.details)
    }
  } catch {
    /* non-JSON body (e.g. proxy 502) */
  }
  return new ApiError(res.status, 'http_error', `Request failed with status ${res.status}`)
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await send(path, opts)
  return (await res.json()) as T
}

/** Authenticated text fetch (report HTML needs the bearer token, so a plain link/iframe src cannot be used). */
export async function requestText(path: string, opts: RequestOptions = {}): Promise<string> {
  const res = await send(path, opts)
  return res.text()
}

export async function requestBlob(path: string, opts: RequestOptions = {}): Promise<Blob> {
  const res = await send(path, opts)
  return res.blob()
}

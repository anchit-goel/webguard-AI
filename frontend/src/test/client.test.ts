import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { ApiError, buildUrl, configureClient, request } from '@/api/client'

describe('API client', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    configureClient({
      getToken: () => 'mock-bearer-token',
      onUnauthorized: vi.fn(),
    })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('buildUrl correctly attaches query parameters and filters out blanks', () => {
    const url = buildUrl('/api/scans', {
      limit: 50,
      offset: 0,
      empty: '',
      undef: undefined,
      nil: null,
      active: true,
    })
    expect(url).toBe('/api/scans?limit=50&offset=0&active=true')
  })

  it('attaches Bearer token to requests', async () => {
    let capturedHeaders: HeadersInit | undefined
    globalThis.fetch = vi.fn().mockImplementation((_url, init) => {
      capturedHeaders = init?.headers
      return Promise.resolve(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }))
    })

    const res = await request<{ status: string }>('/api/health')
    expect(res).toEqual({ status: 'ok' })
    expect((capturedHeaders as Record<string, string>)?.Authorization).toBe('Bearer mock-bearer-token')
  })

  it('normalizes backend error envelopes into ApiError', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: {
              code: 'authorization_required',
              message: 'Confirm authorization for each scan',
            },
          }),
          { status: 403 },
        ),
      ),
    )

    await expect(request('/api/scans', { method: 'POST' })).rejects.toThrowError(ApiError)
    try {
      await request('/api/scans', { method: 'POST' })
    } catch (err: unknown) {
      const apiErr = err as ApiError
      expect(apiErr.status).toBe(403)
      expect(apiErr.code).toBe('authorization_required')
      expect(apiErr.message).toBe('Confirm authorization for each scan')
    }
  })

  it('triggers onUnauthorized on 401 response', async () => {
    const onUnauthorized = vi.fn()
    configureClient({
      getToken: () => 'expired-token',
      onUnauthorized,
    })

    globalThis.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: { code: 'not_authenticated', message: 'A valid bearer session is required' },
          }),
          { status: 401 },
        ),
      ),
    )

    await expect(request('/api/auth/me')).rejects.toThrowError(ApiError)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })
})

import { describe, expect, it } from 'vitest'
import { validateTargetUrl } from '@/lib/targetUrl'

describe('validateTargetUrl', () => {
  it('accepts valid localhost and 127.0.0.1 URLs', () => {
    expect(validateTargetUrl('http://localhost:3000')).toEqual({ ok: true })
    expect(validateTargetUrl('http://localhost:8000/')).toEqual({ ok: true })
    expect(validateTargetUrl('http://127.0.0.1:5000/app')).toEqual({ ok: true })
    expect(validateTargetUrl('https://localhost:8443/')).toEqual({ ok: true })
  })

  it('rejects empty and whitespace-only URLs', () => {
    expect(validateTargetUrl('')).toEqual({ ok: false, error: 'Enter a target URL.' })
    expect(validateTargetUrl('   ')).toEqual({ ok: false, error: 'Enter a target URL.' })
  })

  it('rejects untrimmed URLs with leading or trailing whitespace', () => {
    expect(validateTargetUrl(' http://localhost:3000')).toEqual({
      ok: false,
      error: 'Remove leading or trailing spaces.',
    })
    expect(validateTargetUrl('http://localhost:3000 ')).toEqual({
      ok: false,
      error: 'Remove leading or trailing spaces.',
    })
  })

  it('rejects malformed URLs', () => {
    expect(validateTargetUrl('not-a-valid-url')).toEqual({
      ok: false,
      error: 'Enter a complete URL, e.g. http://localhost:3001/',
    })
  })

  it('rejects unsupported protocols', () => {
    expect(validateTargetUrl('ftp://localhost:21')).toEqual({
      ok: false,
      error: 'Only http:// and https:// URLs are supported.',
    })
    expect(validateTargetUrl('ws://localhost:8080')).toEqual({
      ok: false,
      error: 'Only http:// and https:// URLs are supported.',
    })
  })

  it('rejects URLs with embedded credentials', () => {
    expect(validateTargetUrl('http://admin:secret@localhost:3000')).toEqual({
      ok: false,
      error: 'URLs with embedded credentials are not accepted.',
    })
  })

  it('rejects non-local external domains (safety policy)', () => {
    expect(validateTargetUrl('https://example.com')).toEqual({
      ok: false,
      error: 'LOCAL TARGETS ONLY: the host must be localhost or 127.0.0.1.',
    })
    expect(validateTargetUrl('http://192.168.1.10:8000')).toEqual({
      ok: false,
      error: 'LOCAL TARGETS ONLY: the host must be localhost or 127.0.0.1.',
    })
  })

  it('rejects sensitive query parameters', () => {
    expect(validateTargetUrl('http://localhost:3000/?token=abc123xyz')).toEqual({
      ok: false,
      error: 'Credential or session values are not accepted in target URLs.',
    })
    expect(validateTargetUrl('http://localhost:3000/?api_key=secret')).toEqual({
      ok: false,
      error: 'Credential or session values are not accepted in target URLs.',
    })
    expect(validateTargetUrl('http://localhost:3000/?user_password=foo')).toEqual({
      ok: false,
      error: 'Credential or session values are not accepted in target URLs.',
    })
  })
})

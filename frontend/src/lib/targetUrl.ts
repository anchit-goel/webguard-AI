export interface UrlCheck {
  ok: boolean
  error?: string
}

/**
 * Client-side mirror of backend/config.py::canonical_url so users get instant feedback.
 * The server remains authoritative and its error is always shown too.
 */
export function validateTargetUrl(raw: string): UrlCheck {
  const value = raw
  if (!value.trim()) return { ok: false, error: 'Enter a target URL.' }
  if (value !== value.trim()) return { ok: false, error: 'Remove leading or trailing spaces.' }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return { ok: false, error: 'Enter a complete URL, e.g. http://localhost:3001/' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' }
  }
  if (url.username || url.password) return { ok: false, error: 'URLs with embedded credentials are not accepted.' }
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    return { ok: false, error: 'LOCAL TARGETS ONLY: the host must be localhost or 127.0.0.1.' }
  }
  const sensitive = ['password', 'passwd', 'secret', 'token', 'session', 'api_key', 'apikey', 'authorization', 'credential']
  for (const key of url.searchParams.keys()) {
    if (sensitive.some((word) => key.toLowerCase().includes(word))) {
      return { ok: false, error: 'Credential or session values are not accepted in target URLs.' }
    }
  }
  return { ok: true }
}

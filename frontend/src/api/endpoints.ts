import { request, requestBlob, requestText } from '@/api/client'
import type {
  ActionsPage,
  Dashboard,
  EndpointsPage,
  Finding,
  FindingDetail,
  FindingFilters,
  LoginRequest,
  LoginResponse,
  Me,
  Paged,
  Report,
  Scan,
  Target,
} from '@/types/api'

export const authApi = {
  login: (body: LoginRequest) =>
    request<LoginResponse>('/api/auth/login', { method: 'POST', body, skipUnauthorizedHandler: true }),
  logout: () => request<{ status: string }>('/api/auth/logout', { method: 'POST', skipUnauthorizedHandler: true }),
  me: () => request<Me>('/api/auth/me'),
}

export const targetsApi = {
  list: (limit = 100, offset = 0) => request<Paged<Target>>('/api/targets', { query: { limit, offset } }),
  get: (id: string) => request<Target>(`/api/targets/${id}`),
  create: (url: string) => request<Target>('/api/targets', { method: 'POST', body: { url } }),
}

export const scansApi = {
  list: (limit = 100, offset = 0) => request<Paged<Scan>>('/api/scans', { query: { limit, offset } }),
  get: (id: string) => request<Scan>(`/api/scans/${id}`),
  /** Returns HTTP 202 with the queued scan. */
  create: (target_id: string, authorized: boolean) =>
    request<Scan>('/api/scans', { method: 'POST', body: { target_id, authorized } }),
  cancel: (id: string) => request<Scan>(`/api/scans/${id}/cancel`, { method: 'POST' }),
  actions: (id: string, afterSequence: number, limit = 100) =>
    request<ActionsPage>(`/api/scans/${id}/actions`, { query: { after_sequence: afterSequence, limit } }),
  endpoints: (id: string, limit = 100, offset = 0) =>
    request<EndpointsPage>(`/api/scans/${id}/endpoints`, { query: { limit, offset } }),
  findings: (id: string, filters: FindingFilters = {}, limit = 100, offset = 0) =>
    request<Paged<Finding>>(`/api/scans/${id}/findings`, { query: { ...filters, limit, offset } }),
}

export const findingsApi = {
  get: (id: string) => request<FindingDetail>(`/api/findings/${id}`),
}

export const dashboardApi = {
  get: () => request<Dashboard>('/api/dashboard'),
}

export const reportsApi = {
  list: (scanId: string) => request<Paged<Report>>(`/api/scans/${scanId}/reports`, { query: { limit: 100 } }),
  generate: (scanId: string) => request<Report>(`/api/scans/${scanId}/reports`, { method: 'POST' }),
  html: (reportId: string) => requestText(`/api/reports/${reportId}/download`),
  blob: (reportId: string) => requestBlob(`/api/reports/${reportId}/download`),
}

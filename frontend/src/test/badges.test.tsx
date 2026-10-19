import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SeverityBadge, StatusBadge, ScanStatusBadge } from '@/components/ui'

describe('Badges', () => {
  it('renders SeverityBadge with correct text and glyph', () => {
    render(<SeverityBadge severity="HIGH" />)
    const badge = screen.getByText(/HIGH/i)
    expect(badge).toBeInTheDocument()
    expect(badge.closest('[data-severity]')).toHaveAttribute('data-severity', 'HIGH')
    // Accessible glyph for HIGH is ▲
    expect(screen.getByText('▲')).toBeInTheDocument()
  })

  it('renders StatusBadge with accessible status label', () => {
    render(<StatusBadge status="confirmed" />)
    const badge = screen.getByText('Confirmed')
    expect(badge).toBeInTheDocument()
    expect(badge.closest('[data-status]')).toHaveAttribute('data-status', 'confirmed')
  })

  it('renders ScanStatusBadge with status text', () => {
    render(<ScanStatusBadge status="running" />)
    const badge = screen.getByText(/running/i)
    expect(badge).toBeInTheDocument()
    expect(badge.closest('[data-scan-status]')).toHaveAttribute('data-scan-status', 'running')
  })
})

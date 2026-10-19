import { Play, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { Button, Checkbox, Modal } from '@/components/ui'
import { useCreateScan } from '@/hooks/queries'
import { toast } from '@/store/toast'
import type { Target } from '@/types/api'

export function StartScanModal({ target, open, onClose }: { target: Target; open: boolean; onClose: () => void }) {
  const [authorized, setAuthorized] = useState(false)
  const navigate = useNavigate()
  const create = useCreateScan()

  const close = () => {
    setAuthorized(false)
    create.reset()
    onClose()
  }

  const start = async () => {
    try {
      const scan = await create.mutateAsync({ targetId: target.id, authorized })
      toast.success('Scan queued', 'Opening the live monitor…')
      setAuthorized(false)
      onClose()
      navigate(`/scans/${scan.id}`)
    } catch (err) {
      toast.error('Scan not started', err instanceof ApiError ? err.message : 'Unexpected error')
    }
  }

  const error = create.error instanceof ApiError ? create.error : null

  return (
    <Modal
      open={open}
      onClose={close}
      title="Start security scan"
      description="Every scan needs a fresh authorization confirmation."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button onClick={start} disabled={!authorized} loading={create.isPending}>
            <Play className="h-4 w-4" aria-hidden /> Start scan
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="brut bg-brand-wash p-3 text-ink">
          <p className="font-mono text-[11px] font-bold uppercase">Target</p>
          <p className="break-all font-mono text-sm font-bold">{target.canonical_url}</p>
          <p className="mt-1 font-mono text-[11px]">Authorized origins: {target.allowed_origins.join(', ')}</p>
        </div>

        <p className="flex items-start gap-2 text-sm normal-case">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          The agent will run reconnaissance, discovery and bounded, non-destructive checks (GET-only) against this origin. Nothing outside the
          authorized origin is contacted.
        </p>

        <Checkbox
          checked={authorized}
          onChange={(e) => setAuthorized(e.target.checked)}
          label="I own, or am explicitly authorized to test, this target. It is a local lab."
          description="Sent to the server as authorized: true and stored with the scan as an audit record."
        />

        {error && (
          <p role="alert" className="brut bg-sev-critical/20 p-3 text-sm font-bold">
            {error.message} <span className="font-mono text-[11px] font-normal">({error.code})</span>
          </p>
        )}
      </div>
    </Modal>
  )
}

/** Self-contained trigger + modal so lists and detail pages share the exact same flow. */
export function StartScanButton({ target, size = 'md' }: { target: Target; size?: 'sm' | 'md' | 'lg' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        <Play className="h-4 w-4" aria-hidden /> Start scan
      </Button>
      <StartScanModal target={target} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

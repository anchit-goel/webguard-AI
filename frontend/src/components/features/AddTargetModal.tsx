import { useState, type FormEvent } from 'react'
import { ApiError } from '@/api/client'
import { Button, Input, Modal } from '@/components/ui'
import { useCreateTarget } from '@/hooks/queries'
import { validateTargetUrl } from '@/lib/targetUrl'
import { toast } from '@/store/toast'
import type { Target } from '@/types/api'

export function AddTargetModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (t: Target) => void }) {
  const [url, setUrl] = useState('')
  const [clientError, setClientError] = useState<string | null>(null)
  const create = useCreateTarget()

  const close = () => {
    setUrl('')
    setClientError(null)
    create.reset()
    onClose()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const check = validateTargetUrl(url)
    if (!check.ok) {
      setClientError(check.error ?? 'Invalid URL')
      return
    }
    setClientError(null)
    try {
      const target = await create.mutateAsync(url)
      toast.success('Target added', `${target.canonical_url} is ready to scan.`)
      onCreated?.(target)
      close()
    } catch {
      /* the server error is rendered below via create.error */
    }
  }

  const serverError = create.error instanceof ApiError ? create.error : null
  const fieldError = clientError ?? serverError?.message ?? (create.isError ? 'Could not add target.' : null)

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add target"
      description="Local lab applications only: localhost or 127.0.0.1."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form="add-target-form" loading={create.isPending}>
            Add target
          </Button>
        </>
      }
    >
      <form id="add-target-form" onSubmit={submit} noValidate className="space-y-4">
        <Input
          label="Target URL"
          name="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="http://localhost:3001/"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value)
            if (clientError) setClientError(null)
            if (create.isError) create.reset()
          }}
          error={fieldError}
          hint="Examples: http://localhost:3001/ (HTTP lab) · https://127.0.0.1:3443/ (HTTPS lab, needs a server-side allowed origin)."
          autoFocus
        />
        {serverError && <p className="font-mono text-[11px]">server code: {serverError.code}</p>}
        <p className="muted text-xs normal-case">
          <code>localhost</code> is canonicalized to <code>127.0.0.1</code> by the server. Credentials, tokens and non-local hosts are rejected.
        </p>
      </form>
    </Modal>
  )
}

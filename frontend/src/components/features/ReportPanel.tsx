import { AlertTriangle, Download, FileText, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { reportsApi } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import { Badge, Button, Card, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useGenerateReport, useReportHtml, useReports } from '@/hooks/queries'
import { formatDateTime, shortId } from '@/lib/utils'
import { toast } from '@/store/toast'
import { isTerminal, type Scan } from '@/types/api'

/**
 * The report endpoint needs the bearer token, so neither <iframe src> nor <a href> can load it.
 * We fetch with the Authorization header and hand the text to a sandboxed iframe through srcDoc.
 * sandbox="" (empty) disables scripts, forms, popups and same-origin access entirely.
 */
export function ReportPanel({ scan }: { scan: Scan }) {
  const terminal = isTerminal(scan.status)
  const reports = useReports(scan.id)
  const generate = useGenerateReport(scan.id)
  const [selected, setSelected] = useState<string | undefined>()
  const items = useMemo(() => reports.data?.items ?? [], [reports.data?.items])
  const current = items.find((r) => r.id === selected) ?? items[0]
  const html = useReportHtml(current?.id)
  const [downloading, setDownloading] = useState(false)

  // Select the freshest report whenever the list changes.
  useEffect(() => {
    if (items.length > 0 && !items.some((r) => r.id === selected)) setSelected(items[0].id)
  }, [items, selected])

  const onGenerate = async () => {
    try {
      const report = await generate.mutateAsync()
      setSelected(report.id)
      toast.success('Report generated', `Version ${shortId(report.id)} is ready.`)
    } catch (err) {
      toast.error('Could not generate report', err instanceof ApiError ? err.message : 'Unexpected error')
    }
  }

  const onDownload = async () => {
    if (!current) return
    setDownloading(true)
    try {
      const blob = await reportsApi.blob(current.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `webguard-report-${shortId(scan.id)}-${shortId(current.id)}.html`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error('Download failed', err instanceof ApiError ? err.message : 'Unexpected error')
    } finally {
      setDownloading(false)
    }
  }

  if (!terminal) {
    return (
      <EmptyState
        icon={<FileText className="h-8 w-8" />}
        title="Report available when the scan ends"
        message="Reports can only be generated for completed, partial, failed or cancelled scans."
      />
    )
  }

  return (
    <div className="space-y-5">
      <Card tone="lavender" className="flex flex-wrap items-center gap-3 text-ink">
        <Button onClick={onGenerate} loading={generate.isPending} variant="secondary">
          <RefreshCw className="h-4 w-4" aria-hidden />
          {items.length === 0 ? 'Generate report' : 'Generate new version'}
        </Button>
        <Button onClick={onDownload} loading={downloading} disabled={!current} variant="primary">
          <Download className="h-4 w-4" aria-hidden /> Download HTML
        </Button>
        {items.length > 1 && (
          <label className="flex items-center gap-2 text-xs font-bold uppercase">
            Version
            <select
              className="brut bg-white px-2 py-1.5 font-mono text-xs"
              value={current?.id}
              onChange={(e) => setSelected(e.target.value)}
            >
              {items.map((r) => (
                <option key={r.id} value={r.id}>
                  {shortId(r.id)} · {formatDateTime(r.generated_at)}
                  {r.stale ? ' (stale)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </Card>

      {reports.isLoading && <SkeletonRows rows={2} />}
      {reports.isError && <ErrorState error={reports.error} onRetry={() => reports.refetch()} title="Could not load reports" />}
      {generate.isError && (
        <ErrorState error={generate.error} title="Report generation failed" onRetry={onGenerate} />
      )}

      {!reports.isLoading && items.length === 0 && (
        <EmptyState
          icon={<FileText className="h-8 w-8" />}
          title="No report yet"
          message="Generate an escaped, self-contained HTML audit report from the persisted evidence, trace and score."
        />
      )}

      {current && (
        <>
          {current.stale && (
            <div role="alert" className="brut flex items-start gap-3 bg-zap p-3 text-sm font-bold text-ink shadow-brut-sm">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              This report is stale: the scan changed after it was generated. Generate a new version to include the latest state.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge className="bg-brand-soft text-ink">format: {current.format}</Badge>
            <Badge className="bg-brand-soft text-ink">generated {formatDateTime(current.generated_at)}</Badge>
            <Badge className="bg-brand-soft text-ink">state v{current.state_version}</Badge>
            {current.stale ? <Badge className="bg-zap text-ink">stale</Badge> : <Badge className="bg-sev-low text-ink">current</Badge>}
          </div>

          {html.isLoading && <SkeletonRows rows={4} />}
          {html.isError && <ErrorState error={html.error} onRetry={() => html.refetch()} title="Could not load report preview" />}
          {html.data !== undefined && (
            <iframe
              title={`Report preview ${shortId(current.id)}`}
              sandbox=""
              srcDoc={html.data}
              referrerPolicy="no-referrer"
              className="brut h-[70dvh] w-full bg-white shadow-brut"
            />
          )}
        </>
      )}
    </div>
  )
}

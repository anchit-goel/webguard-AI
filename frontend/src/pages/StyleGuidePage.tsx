import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/features/AppShell'
import { ScoreGauge } from '@/components/features/ScoreGauge'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  CodeBlock,
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  Marquee,
  Modal,
  ProgressBar,
  ScanStatusBadge,
  Select,
  SeverityBadge,
  Skeleton,
  StatusBadge,
  TabPanel,
  Table,
  Tabs,
  TBody,
  Td,
  THead,
  Th,
  Tr,
  OutcomeBadge,
} from '@/components/ui'
import { useDocumentTitle } from '@/hooks/usePage'
import { useThemeStore } from '@/store/theme'
import { toast } from '@/store/toast'
import { ApiError } from '@/api/client'
import type { FindingStatus, ScanStatus, Severity } from '@/types/api'

const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']
const STATUSES: FindingStatus[] = ['confirmed', 'potential', 'needs_review', 'informational', 'false_positive']
const SCAN_STATUSES: ScanStatus[] = ['queued', 'running', 'completed', 'partial', 'failed', 'cancelled']
const SWATCHES = [
  ['Primary purple', '#7C3AED', 'text-white'],
  ['Deep purple', '#4C1D95', 'text-white'],
  ['Lavender', '#DDD6FE', 'text-black'],
  ['Wash', '#EDE9FE', 'text-black'],
  ['Zap yellow', '#FACC15', 'text-black'],
  ['Ink', '#000000', 'text-white'],
] as const

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="inline-block border-b-[6px] border-zap text-2xl">
        {title}
      </h2>
      {children}
    </section>
  )
}

export default function StyleGuidePage() {
  useDocumentTitle('Style guide')
  const { theme, toggle } = useThemeStore()
  const [modal, setModal] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [tab, setTab] = useState('one')
  const [checked, setChecked] = useState(false)

  return (
    <div className="min-h-dvh">
      <Marquee items={['STYLE GUIDE', 'NEO-BRUTALISM + PURPLE', 'THICK BORDERS · HARD SHADOWS · ZERO BLUR']} />
      <div className="mx-auto max-w-6xl space-y-12 p-4 pb-24 lg:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Logo />
          <div className="flex gap-3">
            <Button variant="ghost" size="sm" onClick={toggle} aria-pressed={theme === 'dark'}>
              {theme === 'dark' ? 'Light' : 'Dark'} mode
            </Button>
            <Link to="/" className="brut brut-press bg-zap px-3 py-1.5 font-display text-sm font-bold uppercase text-ink">
              Back to app
            </Link>
          </div>
        </header>
        <h1 className="text-5xl leading-none">Design system</h1>

        <Section id="sg-colors" title="Palette">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {SWATCHES.map(([name, hex, text]) => (
              <div key={hex} className={`brut p-3 shadow-brut-sm ${text}`} style={{ background: hex }}>
                <p className="font-display text-xs font-bold uppercase">{name}</p>
                <p className="font-mono text-xs">{hex}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="sg-type" title="Typography">
          <Card className="space-y-2">
            <p className="font-display text-5xl font-bold uppercase leading-none">Space Grotesk heading</p>
            <p className="text-base normal-case">Body copy in Space Grotesk stays readable at small sizes.</p>
            <p className="font-mono text-sm">Space Mono: GET /unsafe?q=%3Cscript%3E · id 3f9c1a2e</p>
          </Card>
        </Section>

        <Section id="sg-buttons" title="Buttons">
          <div className="flex flex-wrap items-center gap-4">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="danger">
              <Trash2 className="h-4 w-4" aria-hidden /> Danger
            </Button>
            <Button variant="ghost">Ghost</Button>
            <Button disabled>Disabled</Button>
            <Button loading>Loading</Button>
            <Button size="sm">Small</Button>
            <Button size="lg">
              <Plus className="h-5 w-5" aria-hidden /> Large
            </Button>
          </div>
          <p className="muted text-xs">Hover lifts (−2px) and grows the shadow; press sinks into it (+4px) with the shadow removed.</p>
        </Section>

        <Section id="sg-badges" title="Badges">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              {SEVERITIES.map((s) => (
                <SeverityBadge key={s} severity={s} />
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {STATUSES.map((s) => (
                <StatusBadge key={s} status={s} />
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {SCAN_STATUSES.map((s) => (
                <ScanStatusBadge key={s} status={s} />
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <OutcomeBadge outcome="success" />
              <OutcomeBadge outcome="partial" />
              <OutcomeBadge outcome="error" />
              <OutcomeBadge outcome="blocked" />
              <OutcomeBadge outcome={null} />
              <Badge className="bg-surface">Generic</Badge>
              <span className="sticker rotate-3">Sticker</span>
            </div>
          </div>
        </Section>

        <Section id="sg-cards" title="Cards & score gauge">
          <div className="grid gap-6 md:grid-cols-3">
            <Card>White surface card</Card>
            <Card tone="lavender" sticker="New">
              Lavender card with sticker
            </Card>
            <Card tone="purple" interactive tabIndex={0}>
              Interactive purple card
            </Card>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            <ScoreGauge score={73} risk="HIGH" />
            <ScoreGauge score={96.5} risk="LOW" />
            <ScoreGauge score={null} risk="UNKNOWN" provisional />
          </div>
        </Section>

        <Section id="sg-forms" title="Form controls">
          <Card className="grid gap-5 md:grid-cols-2">
            <Input label="Text input" placeholder="http://localhost:3001/" hint="Helpful hint text." />
            <Input label="With error" defaultValue="https://example.com" error="LOCAL TARGETS ONLY: the host must be localhost or 127.0.0.1." />
            <Select label="Select">
              <option>All severities</option>
              <option>CRITICAL</option>
              <option>HIGH</option>
            </Select>
            <Checkbox
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              label="I am authorized to test this target"
              description="Keyboard focus shows a thick yellow ring."
            />
          </Card>
        </Section>

        <Section id="sg-overlays" title="Modal, drawer & toasts">
          <div className="flex flex-wrap gap-4">
            <Button onClick={() => setModal(true)}>Open modal</Button>
            <Button variant="secondary" onClick={() => setDrawer(true)}>
              Open drawer
            </Button>
            <Button variant="ghost" onClick={() => toast.success('Saved', 'Everything is fine.')}>
              Success toast
            </Button>
            <Button variant="ghost" onClick={() => toast.error('Request failed', 'The backend said no.')}>
              Error toast
            </Button>
            <Button variant="ghost" onClick={() => toast.warning('Heads up')}>
              Warning toast
            </Button>
            <Button variant="ghost" onClick={() => toast.info('FYI')}>
              Info toast
            </Button>
          </div>
          <Modal open={modal} onClose={() => setModal(false)} title="Example modal" description="Native dialog: focus is trapped, Esc closes."
            footer={<Button onClick={() => setModal(false)}>Got it</Button>}>
            <p className="text-sm normal-case">Click the backdrop, press Esc, or use the button to close.</p>
          </Modal>
          <Drawer open={drawer} onClose={() => setDrawer(false)} title="Example drawer">
            <p className="text-sm normal-case">Used for finding details.</p>
          </Drawer>
        </Section>

        <Section id="sg-tabs" title="Tabs">
          <Tabs
            label="Example tabs"
            idPrefix="sg"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'one', label: 'Overview' },
              { id: 'two', label: 'Findings', count: 5 },
              { id: 'three', label: 'Trace', count: 12 },
            ]}
          />
          <TabPanel id="one" idPrefix="sg" active={tab === 'one'}>
            Arrow keys, Home and End move between tabs.
          </TabPanel>
          <TabPanel id="two" idPrefix="sg" active={tab === 'two'}>
            Second panel.
          </TabPanel>
          <TabPanel id="three" idPrefix="sg" active={tab === 'three'}>
            Third panel.
          </TabPanel>
        </Section>

        <Section id="sg-table" title="Table">
          <Table aria-label="Example table">
            <THead>
              <tr>
                <Th sort="desc" onSort={() => undefined}>
                  Severity
                </Th>
                <Th>Finding</Th>
                <Th>Status</Th>
              </tr>
            </THead>
            <TBody>
              <Tr className="border-l-[10px] border-l-brand-deep">
                <Td>
                  <SeverityBadge severity="HIGH" />
                </Td>
                <Td className="font-bold">Reflected XSS</Td>
                <Td>
                  <StatusBadge status="confirmed" />
                </Td>
              </Tr>
              <Tr className="border-l-[10px] border-dashed border-l-brand">
                <Td>
                  <SeverityBadge severity="MEDIUM" />
                </Td>
                <Td className="font-bold">SQL injection indicator</Td>
                <Td>
                  <StatusBadge status="potential" />
                </Td>
              </Tr>
            </TBody>
          </Table>
        </Section>

        <Section id="sg-code" title="Code block (always escaped text)">
          <CodeBlock
            language="json"
            title="evidence"
            code={JSON.stringify({ payload: '<script>alert(1)</script>', status: 200, reflected: true, confidence: 0.5, note: null }, null, 2)}
          />
          <p className="muted text-xs normal-case">The payload above is shown as inert text. Scan data is never rendered as HTML.</p>
        </Section>

        <Section id="sg-feedback" title="Progress, skeleton, empty & error states">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <ProgressBar label="Example determinate" value={62} />
              <ProgressBar label="Example indeterminate" />
              <Skeleton className="h-16" />
            </div>
            <EmptyState title="Nothing here yet" message="Empty states always explain what to do next." action={<Button size="sm">Call to action</Button>} />
          </div>
          <ErrorState error={new ApiError(409, 'scan_active', 'Only one active scan is supported')} onRetry={() => toast.info('Retrying…')} />
        </Section>
      </div>
    </div>
  )
}

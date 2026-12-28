'use client'

import { useState } from 'react'
import { Download, FileSignature, LoaderCircle, Send } from 'lucide-react'

export type ContractDefaults = Partial<{
  employeeName: string
  jobTitle: string
  department: string
  workArrangement: string
  contractType: string
  startDate: string
  basicSalary: string
}>

type ContractFormState = {
  employeeName: string
  jobTitle: string
  department: string
  lineManager: string
  workArrangement: string
  dutyStation: string
  contractType: string
  startDate: string
  endDate: string
  probationPeriod: string
  basicSalary: string
  allowances: string
  workingHours: string
  annualLeave: string
  noticePeriod: string
  governingLaw: string
  signingDeadline: string
}

export default function ContractForm({
  candidateId,
  defaults,
  offerSent,
  signedOfferReceived,
  contractStatus,
  contractReference,
}: {
  candidateId: string
  defaults: ContractDefaults
  offerSent: boolean
  signedOfferReceived: boolean
  contractStatus?: string | null
  contractReference?: string | null
}) {
  const [form, setForm] = useState<ContractFormState>({
    employeeName: defaults.employeeName ?? '',
    jobTitle: defaults.jobTitle ?? '',
    department: defaults.department ?? 'Finance',
    lineManager: '',
    workArrangement: defaults.workArrangement ?? 'Remote',
    dutyStation: 'Kigali, Rwanda (working remotely)',
    contractType: defaults.contractType ?? 'Fixed-Term',
    startDate: defaults.startDate ?? '',
    endDate: '',
    probationPeriod: '3 months',
    basicSalary: defaults.basicSalary ?? '4500',
    allowances: 'Any bonuses and allowances applicable to this role, location and contract will be confirmed by Human Resources in writing. Nothing in this contract guarantees any bonus or allowance unless stated here.',
    workingHours: 'Full-time, during the working hours agreed with your line manager and confirmed by Human Resources.',
    annualLeave: 'Annual leave in accordance with CARE International policy and applicable law, as confirmed by Human Resources during onboarding.',
    noticePeriod: 'Either party may end this contract by giving the notice required by CARE International policy and applicable law, as confirmed by Human Resources.',
    governingLaw: 'the laws of Rwanda',
    signingDeadline: '',
  })
  const [conditionsVerified, setConditionsVerified] = useState(signedOfferReceived)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [previewing, setPreviewing] = useState(false)

  const payload = () => JSON.stringify({ submissionId: candidateId, ...form, basicSalary: Number(form.basicSalary), conditionsVerified })

  async function issueContract(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setStatus('')
    try {
      const response = await fetch('/api/admin/candidates/contract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload() })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Contract could not be issued.')
      setStatus(data.message)
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Contract could not be issued.') } finally { setBusy(false) }
  }

  async function downloadDraft() {
    const formElement = document.getElementById('contract-form') as HTMLFormElement | null
    if (formElement && !formElement.reportValidity()) return
    setPreviewing(true); setStatus('')
    try {
      const response = await fetch('/api/admin/candidates/contract/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload() })
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || 'Draft could not be generated.') }
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = `contract-draft-${form.employeeName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`
      link.click()
      URL.revokeObjectURL(url)
      setStatus('Draft downloaded. Nothing was sent to the candidate.')
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Draft could not be generated.') } finally { setPreviewing(false) }
  }

  const inputClass = 'h-10 rounded-xl border border-border bg-background px-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60'
  const field = (key: keyof ContractFormState, label: string, type = 'text') => (
    <label className="grid gap-1.5 text-sm font-semibold"><span>{label}</span>
      <input required disabled={busy} type={type} value={form[key]} onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} className={inputClass} />
    </label>
  )
  const area = (key: keyof ContractFormState, label: string) => (
    <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2"><span>{label}</span>
      <textarea required disabled={busy} rows={2} value={form[key]} onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} className="rounded-xl border border-border bg-background px-3 py-2 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60" />
    </label>
  )

  return (
    <section id="contract-form-section" className="mt-6 rounded-3xl border border-primary/20 bg-primary/5 p-5">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary"><FileSignature className="size-5" /></div>
        <div>
          <h2 className="font-semibold">Issue employment contract</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Admins can issue the formal contract once the conditional offer has been sent and its pre-employment
            conditions verified. The contract PDF uses the same professional block format as the offer letter:
            summary table, numbered clause blocks and a signature page.
            {contractStatus === 'sent' && contractReference ? ` A contract (${contractReference}) has already been sent; issuing again with changed terms sends a new copy.` : ''}
          </p>
          {!offerSent && <p className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">Issue the conditional offer first. You can still prepare and download a contract draft.</p>}
        </div>
      </div>
      <form id="contract-form" onSubmit={issueContract} className="mt-5 grid gap-4 sm:grid-cols-2">
        {field('employeeName', 'Employee full name')}
        {field('jobTitle', 'Job title')}
        {field('department', 'Department / programme')}
        {field('lineManager', 'Line manager')}
        {field('workArrangement', 'Work arrangement')}
        {field('dutyStation', 'Duty station')}
        {field('contractType', 'Contract type')}
        {field('probationPeriod', 'Probation period')}
        {field('startDate', 'Contract start date', 'date')}
        {field('endDate', 'Contract end date', 'date')}
        <label className="grid gap-1.5 text-sm font-semibold"><span>Basic salary (USD per month)</span>
          <div className="flex h-10 items-center overflow-hidden rounded-xl border border-border bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <span className="border-r border-border bg-muted px-3 text-sm font-medium text-muted-foreground">USD</span>
            <input required disabled={busy} type="number" min="1" step="any" inputMode="decimal" value={form.basicSalary} onChange={event => setForm(previous => ({ ...previous, basicSalary: event.target.value }))} className="h-full min-w-0 flex-1 bg-transparent px-3 font-normal outline-none disabled:opacity-60" />
            <span className="px-3 text-sm font-medium text-muted-foreground">/ month</span>
          </div>
        </label>
        {field('signingDeadline', 'Sign and return by', 'date')}
        {area('allowances', 'Allowances and benefits')}
        {area('workingHours', 'Working hours')}
        {area('annualLeave', 'Annual leave')}
        {area('noticePeriod', 'Notice period')}
        {field('governingLaw', 'Governing law')}
        <div className="rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm"><span className="font-semibold">Contract reference</span><p className="mt-1 font-mono text-xs text-muted-foreground">Automatically generated when the contract is issued.</p></div>
        <label className="flex items-start gap-3 rounded-xl border border-border bg-background px-3 py-3 text-sm sm:col-span-2">
          <input type="checkbox" checked={conditionsVerified} disabled={busy || signedOfferReceived} onChange={event => setConditionsVerified(event.target.checked)} className="mt-0.5 size-4" />
          <span>
            <span className="font-semibold">Pre-employment conditions verified</span>
            <span className="mt-0.5 block text-muted-foreground">
              {signedOfferReceived
                ? 'The signed offer has been recorded as received.'
                : 'Tick only after the signed offer and required documents/checks have been verified. Required to issue before the signed offer is recorded.'}
            </span>
          </span>
        </label>
        <button type="button" onClick={downloadDraft} disabled={busy || previewing} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-primary/30 bg-background px-4 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50">
          {previewing ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}{previewing ? 'Preparing draft…' : 'Download draft PDF'}
        </button>
        <button type="submit" disabled={busy || !offerSent} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}{busy ? 'Generating and sending…' : 'Issue contract and notify candidate'}
        </button>
      </form>
      {status && <p role="status" className="mt-4 rounded-xl bg-background px-3 py-2 text-sm text-muted-foreground">{status}</p>}
    </section>
  )
}

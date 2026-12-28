'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, FileText, LoaderCircle, Search, Trash2 } from 'lucide-react'

type ApplicantStatus = 'ready' | 'sent' | 'failed' | 'generating'
type FilterStatus = 'all' | 'awaiting' | 'received' | 'attention'

type Applicant = {
  id: string
  fullName: string
  email: string
  completedAt: string | null
  jobTitle: string | null
  reference: string | null
  salary: string
  sentAt: string
  acceptanceDeadline: string
  status: ApplicantStatus
  canDelete: boolean
  deleteAvailableOn: string | null
  contractStatus: string | null
  contractReference: string | null
}

const filters: { key: FilterStatus; label: string }[] = [
  { key: 'all', label: 'All completed applicants' },
  { key: 'awaiting', label: 'Offer not received' },
  { key: 'received', label: 'Offer received' },
  { key: 'attention', label: 'Needs attention' },
]

const statusLabel: Record<ApplicantStatus, string> = {
  ready: 'Ready to issue',
  sent: 'Offer received',
  failed: 'Failed',
  generating: 'Generating',
}
const completedDateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })

function matchesFilter(applicant: Applicant, filter: FilterStatus) {
  if (filter === 'all') return true
  if (filter === 'awaiting') return applicant.status !== 'sent'
  if (filter === 'received') return applicant.status === 'sent'
  return applicant.status === 'failed' || applicant.status === 'generating'
}

export default function OfferApplicantDirectory({ applicants }: { applicants: Applicant[] }) {
  const router = useRouter()
  const [filter, setFilter] = useState<FilterStatus>('all')
  const [search, setSearch] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  async function deleteOffer(applicant: Applicant) {
    if (!window.confirm(`Permanently delete the sent offer letter for ${applicant.fullName}? This cannot recall the email already delivered. The offer details and document checklist will be removed; the candidate's assessment record will remain.`)) return
    setDeletingId(applicant.id)
    setMessage(null)
    try {
      const response = await fetch(`/api/admin/candidates/${applicant.id}/offer`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not delete the offer.')
      setMessage({ text: `Offer letter deleted for ${applicant.fullName}. The candidate's assessment record remains.`, error: false })
      router.refresh()
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Could not delete the offer.', error: true })
    } finally {
      setDeletingId(null)
    }
  }

  const counts = useMemo(() => ({
    all: applicants.length,
    awaiting: applicants.filter(applicant => applicant.status !== 'sent').length,
    received: applicants.filter(applicant => applicant.status === 'sent').length,
    attention: applicants.filter(applicant => applicant.status === 'failed' || applicant.status === 'generating').length,
  }), [applicants])

  const visibleApplicants = useMemo(() => {
    const query = search.trim().toLowerCase()
    return [...applicants]
      .sort((left, right) => {
        const leftDate = left.completedAt ? new Date(left.completedAt).getTime() : Number.NEGATIVE_INFINITY
        const rightDate = right.completedAt ? new Date(right.completedAt).getTime() : Number.NEGATIVE_INFINITY
        return rightDate - leftDate || left.fullName.localeCompare(right.fullName)
      })
      .filter(applicant => {
        if (!matchesFilter(applicant, filter)) return false
        if (!query) return true
        return [applicant.fullName, applicant.email, applicant.jobTitle, applicant.reference]
          .some(value => value?.toLowerCase().includes(query))
      })
  }, [applicants, filter, search])

  return (
    <section className="mt-8 overflow-hidden rounded-3xl border border-[#ded8ca] bg-white">
      <div className="flex flex-col gap-4 border-b border-[#ded8ca] p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#101b30]">Offer applicants</h2>
          <p className="mt-1 text-sm text-[#455c7d]">Applicants who completed an assessment are sorted by completion date, newest first. Filter by whether an offer was received.</p>
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter offer applicants">
            {filters.map(item => {
              const active = filter === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item.key)}
                  className={`rounded-full border px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47700] focus-visible:ring-offset-2 ${active ? 'border-[#101b30] bg-[#101b30] text-white' : 'border-[#ded8ca] bg-white text-[#455c7d] hover:border-[#f47700] hover:text-[#101b30]'}`}
                >
                  {item.label} <span className="ml-1 tabular-nums opacity-75">{counts[item.key]}</span>
                </button>
              )
            })}
          </div>
          <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-[#ded8ca] px-3 text-[#455c7d] focus-within:border-[#f47700] focus-within:ring-2 focus-within:ring-[#f47700]/20 lg:max-w-xs">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only">Search applicants by name, email, role, or reference</span>
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search applicants"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#101b30] outline-none placeholder:text-[#455c7d]"
            />
          </label>
        </div>
      </div>

      {applicants.length === 0 ? (
        <div className="flex flex-col items-center gap-3 p-12 text-center text-[#455c7d]">
          <FileText className="size-8 text-[#f47700]" aria-hidden="true" />
          <p>No applicants with completed assessments are waiting for an offer or have received one yet.</p>
        </div>
      ) : visibleApplicants.length === 0 ? (
        <p className="p-8 text-center text-sm text-[#455c7d]">No applicants match this filter. Try another status or search term.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] text-left text-sm">
            <thead className="border-b border-[#ded8ca] text-[#455c7d]">
              <tr>
                <th className="px-5 py-4 font-semibold">Applicant</th>
                <th className="px-5 py-4 font-semibold">Assessment completed</th>
                <th className="px-5 py-4 font-semibold">Role</th>
                <th className="px-5 py-4 font-semibold">Reference</th>
                <th className="px-5 py-4 font-semibold">Salary (USD/month)</th>
                <th className="px-5 py-4 font-semibold">Sent</th>
                <th className="px-5 py-4 font-semibold">Accept by</th>
                <th className="px-5 py-4 font-semibold">Status</th>
              <th className="px-5 py-4 font-semibold">Contract</th>
                <th className="px-5 py-4 text-right font-semibold"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {visibleApplicants.map(applicant => (
                <tr key={applicant.id} className="border-b border-[#ded8ca] last:border-0">
                  <td className="px-5 py-4">
                    <Link href={`/admin/candidates/${applicant.id}`} className="font-semibold text-[#101b30] hover:text-[#f47700]">{applicant.fullName}</Link>
                    <p className="text-xs text-[#455c7d]">{applicant.email}</p>
                  </td>
                  <td className="px-5 py-4 text-[#455c7d]">{applicant.completedAt ? completedDateFormat.format(new Date(applicant.completedAt)) : '—'}</td>
                  <td className="px-5 py-4 text-[#101b30]">{applicant.jobTitle ?? '—'}</td>
                  <td className="px-5 py-4 font-mono text-xs text-[#455c7d]">{applicant.reference ?? '—'}</td>
                  <td className="px-5 py-4 text-[#101b30]">{applicant.salary}</td>
                  <td className="px-5 py-4 text-[#455c7d]">{applicant.sentAt}</td>
                  <td className="px-5 py-4 text-[#455c7d]">{applicant.acceptanceDeadline}</td>
                  <td className="px-5 py-4">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${applicant.status === 'sent' ? 'bg-emerald-100 text-emerald-800' : applicant.status === 'ready' ? 'bg-[#fff0dc] text-[#9a4a00]' : 'bg-amber-100 text-amber-800'}`}>
                      {statusLabel[applicant.status]}
                    </span>
                    {applicant.status === 'failed' && <p className="mt-1 text-xs text-[#455c7d]">Previous attempt failed</p>}
                  </td>
                  <td className="px-5 py-4">
                    {applicant.contractStatus === 'sent' ? (
                      <span className="flex flex-col items-start gap-1">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Contract sent</span>
                        {applicant.contractReference && <span className="font-mono text-xs text-[#455c7d]">{applicant.contractReference}</span>}
                        <a href={`/api/admin/candidates/${applicant.id}/contract-pdf`} className="inline-flex items-center gap-1 text-xs font-semibold text-[#101b30] hover:text-[#f47700]"><Download className="size-3.5" aria-hidden="true" />Contract PDF</a>
                      </span>
                    ) : applicant.contractStatus === 'failed' ? (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Contract failed</span>
                    ) : applicant.contractStatus === 'generating' ? (
                      <span className="text-xs text-[#455c7d]">Contract in progress</span>
                    ) : applicant.status === 'sent' ? (
                      <Link href={`/admin/candidates/${applicant.id}#contract-form-section`} className="inline-flex items-center gap-2 rounded-xl bg-[#101b30] px-3 py-2 font-semibold text-white transition hover:opacity-90"><FileText className="size-4" aria-hidden="true" />Issue contract</Link>
                    ) : (
                      <span className="text-xs text-[#455c7d]">After offer</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {applicant.status === 'sent' && <div className="flex flex-col items-end gap-2"><div className="flex items-center gap-2"><a href={`/api/admin/candidates/${applicant.id}/offer-pdf`} className="inline-flex items-center gap-2 rounded-xl border border-[#ded8ca] px-3 py-2 font-semibold text-[#101b30] transition hover:border-[#f47700] hover:text-[#f47700]"><Download className="size-4" aria-hidden="true" />PDF</a>{applicant.canDelete && <button type="button" onClick={() => deleteOffer(applicant)} disabled={deletingId !== null} className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-3 py-2 font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-60" aria-label={`Delete old offer for ${applicant.fullName}`}>{deletingId === applicant.id ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />}{deletingId === applicant.id ? 'Deleting…' : 'Delete old offer'}</button>}</div>{!applicant.canDelete && applicant.deleteAvailableOn && <span className="text-xs text-[#455c7d]">Delete available after {applicant.deleteAvailableOn} UTC</span>}</div>}
                    {(applicant.status === 'ready' || applicant.status === 'failed') && <Link href={`/admin/candidates/${applicant.id}#offer-form`} className="inline-flex items-center gap-2 rounded-xl bg-[#f47700] px-3 py-2 font-semibold text-white transition hover:opacity-90"><FileText className="size-4" aria-hidden="true" />{applicant.status === 'failed' ? 'Retry offer' : 'Issue offer'}</Link>}
                    {applicant.status === 'generating' && <span className="text-xs text-[#455c7d]">Offer in progress</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-[#ded8ca] px-5 py-3 text-xs text-[#455c7d]" aria-live="polite">
        Showing {visibleApplicants.length} of {applicants.length} applicants
      </p>
      {message && <p role={message.error ? 'alert' : 'status'} className={`px-5 pb-4 text-sm font-semibold ${message.error ? 'text-red-700' : 'text-[#28704d]'}`}>{message.text}</p>}
    </section>
  )
}

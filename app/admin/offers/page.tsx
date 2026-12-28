import { redirect } from 'next/navigation'
import AdminSidebar from '@/components/admin-sidebar'
import OfferApplicantDirectory from '@/components/offer-applicant-directory'
import OfferDocumentTracker from '@/components/offer-document-tracker'
import { OFFER_DOCUMENT_CHECKLIST } from '@/lib/offer-document-checklist'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

type OfferRow = {
  id: string
  full_name: string
  email: string
  offer_status: string
  offer_response_status: 'awaiting_response' | 'signed_received' | 'declined' | 'withdrawn'
  offer_hr_reference: string | null
  offer_job_title: string | null
  offer_basic_salary: number | null
  offer_sent_at: string | null
  decision_at: string | null
  offer_acceptance_deadline: string | null
  offer_document_deadline: string | null
  offer_error: string | null
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
const formatDate = (value: string | null) => (value ? dateFormat.format(new Date(value)) : '—')
const OFFER_DELETE_AGE_MS = 7 * 24 * 60 * 60 * 1000

export default async function OffersPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) redirect('/admin/login')

  const adminSupabase = createAdminClient()
  const { data, error: offersError } = await adminSupabase
    .from('assessment_submissions')
    .select('id,full_name,email,offer_status,offer_response_status,offer_hr_reference,offer_job_title,offer_basic_salary,offer_sent_at,decision_at,offer_acceptance_deadline,offer_document_deadline,offer_error')
    .in('offer_status', ['sent', 'failed', 'generating'])
    .order('offer_sent_at', { ascending: false, nullsFirst: false })
  if (offersError) throw new Error(`Could not load offers: ${offersError.message}`)
  const offers = (data ?? []) as OfferRow[]
  // Contract columns arrive with supabase/migrations/20261228130000_add_contract_issuance.sql;
  // tolerate their absence so this page keeps working before it is applied.
  const { data: contractData, error: contractError } = await adminSupabase
    .from('assessment_submissions')
    .select('id,contract_status,contract_reference,contract_sent_at')
    .not('contract_status', 'is', null)
  const contractStorageReady = !contractError
  const contractById = new Map((contractData ?? []).map(row => [row.id as string, row]))
  const contractsSent = (contractData ?? []).filter(row => row.contract_status === 'sent').length
  const sentOffers = offers.filter(offer => offer.offer_status === 'sent')
  const sent = sentOffers.length
  const checklistRows = sentOffers.flatMap(offer => OFFER_DOCUMENT_CHECKLIST.map(document => ({
    submission_id: offer.id,
    document_key: document.key,
    document_label: document.label,
  })))
  if (checklistRows.length) {
    const { error } = await adminSupabase.from('offer_document_submissions').upsert(checklistRows, { onConflict: 'submission_id,document_key', ignoreDuplicates: true })
    if (error) throw new Error(`Could not initialize offer document checklists: ${error.message}`)
  }
  const { data: documentRows, error: documentsError } = sentOffers.length
    ? await adminSupabase.from('offer_document_submissions').select('submission_id,document_key,document_label,status,reminder_count,last_reminder_at').in('submission_id', sentOffers.map(offer => offer.id))
    : { data: [] as { submission_id: string; document_key: string; document_label: string; status: string; reminder_count: number; last_reminder_at: string | null }[], error: null }
  if (documentsError) throw new Error(`Could not load offer document checklists: ${documentsError.message}`)
  const offerDocumentCandidates = sentOffers.map(offer => {
    const candidateDocs = (documentRows ?? []).filter(row => row.submission_id === offer.id)
    const reminderCount = candidateDocs.reduce((maximum, row) => Math.max(maximum, row.reminder_count ?? 0), 0)
    return {
      id: offer.id,
      name: offer.full_name,
      email: offer.email,
      role: offer.offer_job_title,
      reference: offer.offer_hr_reference,
      deadline: offer.offer_document_deadline ? formatDate(offer.offer_document_deadline) : null,
      responseStatus: offer.offer_response_status,
      reminderCount,
    }
  })

  const { data: completedInvites, error: invitesError } = await adminSupabase.from('assessment_invites').select('submission_id,completed_at').eq('status', 'completed').not('submission_id', 'is', null)
  if (invitesError) throw new Error(`Could not load completed assessments: ${invitesError.message}`)
  const completedAtBySubmission = new Map<string, string>()
  for (const invite of completedInvites ?? []) {
    if (!invite.submission_id || !invite.completed_at) continue
    const previous = completedAtBySubmission.get(invite.submission_id)
    if (!previous || invite.completed_at > previous) completedAtBySubmission.set(invite.submission_id, invite.completed_at)
  }
  const activeOfferIds = new Set(offers.filter(offer => offer.offer_status === 'sent' || offer.offer_status === 'generating').map(offer => offer.id))
  const eligibleIds = [...new Set((completedInvites ?? []).map(invite => invite.submission_id as string))].filter(id => !activeOfferIds.has(id))
  const { data: eligibleData, error: eligibleError } = eligibleIds.length
    ? await adminSupabase.from('assessment_submissions').select('id,full_name,email,offer_status').in('id', eligibleIds)
    : { data: [] as { id: string; full_name: string; email: string; offer_status: string | null }[], error: null }
  if (eligibleError) throw new Error(`Could not load applicants ready for an offer: ${eligibleError.message}`)
  const eligible = eligibleData ?? []
  const directoryOfferIds = new Set(offers.map(offer => offer.id))
  const directoryApplicants = [
    ...offers.map(offer => {
      const deleteAvailableAt = offer.offer_sent_at ? new Date(new Date(offer.offer_sent_at).getTime() + OFFER_DELETE_AGE_MS) : null
      return {
        id: offer.id,
        fullName: offer.full_name,
        email: offer.email,
        completedAt: completedAtBySubmission.get(offer.id) ?? null,
        jobTitle: offer.offer_job_title,
        reference: offer.offer_hr_reference,
        salary: offer.offer_basic_salary ? `USD ${Number(offer.offer_basic_salary).toLocaleString('en-US')}` : '—',
        sentAt: formatDate(offer.offer_sent_at),
        acceptanceDeadline: formatDate(offer.offer_acceptance_deadline),
        status: offer.offer_status === 'sent' ? 'sent' as const : offer.offer_status === 'failed' ? 'failed' as const : 'generating' as const,
        contractStatus: (contractById.get(offer.id)?.contract_status as string | undefined) ?? null,
        contractReference: (contractById.get(offer.id)?.contract_reference as string | undefined) ?? null,
        canDelete: offer.offer_status === 'sent' && deleteAvailableAt !== null && Date.now() > deleteAvailableAt.getTime(),
        deleteAvailableOn: deleteAvailableAt ? dateTimeFormat.format(deleteAvailableAt) : null,
      }
    }),
    ...eligible.filter(candidate => !directoryOfferIds.has(candidate.id)).map(candidate => ({
      id: candidate.id,
      fullName: candidate.full_name,
      email: candidate.email,
      completedAt: completedAtBySubmission.get(candidate.id) ?? null,
      jobTitle: null,
      reference: null,
      salary: '—',
      sentAt: '—',
      acceptanceDeadline: '—',
      status: 'ready' as const,
      contractStatus: null,
      contractReference: null,
      canDelete: false,
      deleteAvailableOn: null,
    })),
  ]
  const readyToIssue = directoryApplicants.filter(applicant => applicant.status === 'ready').length

  return (
    <div className="min-h-screen bg-[#faf8f2] lg:flex">
      <AdminSidebar />
      <main className="min-w-0 flex-1 p-6 lg:p-12">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#f47700]">CARE International</p>
        <h1 className="mt-3 text-4xl font-semibold text-[#101b30]">Offers &amp; contracts</h1>
        <p className="mt-3 max-w-2xl text-lg text-[#455c7d]">Track offer letters, issue employment contracts, and follow post-offer documents. Every candidate who completed an assessment is eligible for an offer; initial application document requests are tracked separately. Sent offers can be deleted after seven days.</p>

        <dl className="mt-8 grid max-w-4xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#ded8ca] bg-white p-5"><dt className="text-sm text-[#455c7d]">Ready to issue</dt><dd className="mt-1 text-3xl font-semibold text-[#101b30]">{readyToIssue}</dd></div>
          <div className="rounded-2xl border border-[#ded8ca] bg-white p-5"><dt className="text-sm text-[#455c7d]">Offers sent</dt><dd className="mt-1 text-3xl font-semibold text-[#101b30]">{sent}</dd></div>
          <div className="rounded-2xl border border-[#ded8ca] bg-white p-5"><dt className="text-sm text-[#455c7d]">Contracts sent</dt><dd className="mt-1 text-3xl font-semibold text-[#101b30]">{contractsSent}</dd></div>
          <div className="rounded-2xl border border-[#ded8ca] bg-white p-5"><dt className="text-sm text-[#455c7d]">Needs attention</dt><dd className="mt-1 text-3xl font-semibold text-[#101b30]">{offers.length - sent}</dd></div>
        </dl>

        {!contractStorageReady && <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">Contract issuing needs the database migration <span className="font-mono">supabase/migrations/20261228130000_add_contract_issuance.sql</span> applied in Supabase. Contract drafts can still be prepared and downloaded from a candidate page.</p>}

        <OfferApplicantDirectory applicants={directoryApplicants} />

        <OfferDocumentTracker candidates={offerDocumentCandidates} documents={(documentRows ?? []) as { submission_id: string; document_key: string; document_label: string; status: 'pending' | 'received' | 'not_applicable'; reminder_count: number; last_reminder_at: string | null }[]} />

      </main>
    </div>
  )
}

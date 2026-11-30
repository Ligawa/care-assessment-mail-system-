import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasValidCallReferenceAuthorization } from '@/lib/call-reference-auth'

const requestSchema = z.object({
  reference: z.string().trim().min(5).max(64),
  candidateEmail: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
  candidateName: z.union([z.string().trim().min(2).max(160), z.literal('')]).optional(),
})

type IdentityRecord = { email: string | null; full_name: string | null }

function matchesIdentity(record: IdentityRecord, email?: string, name?: string) {
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const emailMatches = Boolean(email && record.email?.trim().toLowerCase() === email.trim().toLowerCase())
  const nameMatches = Boolean(name && record.full_name && normalize(record.full_name) === normalize(name))
  return emailMatches || nameMatches
}

function notVerified() {
  return NextResponse.json({ verified: false, recordType: 'unknown', status: 'not_verified' })
}

export async function POST(request: Request) {
  try {
    if (!hasValidCallReferenceAuthorization(request.headers.get('authorization'))) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }
  } catch {
    return NextResponse.json({ error: 'Reference verification is not configured.' }, { status: 503 })
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Provide a reference number and the candidate email or full name.' }, { status: 400 })

  const reference = parsed.data.reference.replace(/\s+/g, '').toUpperCase()
  const isJobReference = /^CARE-[A-F0-9]{8}$/.test(reference)
  const isCandidateReference = /^CARE-\d{4}-[A-F0-9]{8}$/.test(reference)
  if (!isJobReference && !isCandidateReference) return notVerified()

  const admin = createAdminClient()
  if (isJobReference) {
    const { data: assessment, error } = await admin.from('assessment_roles').select('status').eq('access_code', reference).maybeSingle()
    if (error) return NextResponse.json({ error: 'Unable to verify this reference right now.' }, { status: 500 })
    return assessment?.status === 'published'
      ? NextResponse.json({ verified: true, recordType: 'job', status: 'published' })
      : notVerified()
  }

  const { data: offer, error: offerError } = await admin.from('assessment_submissions')
    .select('full_name,email,offer_status,offer_response_status')
    .eq('offer_hr_reference', reference)
    .maybeSingle()
  if (offerError) return NextResponse.json({ error: 'Unable to verify this reference right now.' }, { status: 500 })
  if (offer) {
    if (!matchesIdentity(offer, parsed.data.candidateEmail, parsed.data.candidateName) || offer.offer_status !== 'sent') return notVerified()
    const status = offer.offer_response_status === 'withdrawn'
      ? 'withdrawn'
      : offer.offer_response_status === 'declined'
        ? 'declined'
        : offer.offer_response_status === 'signed_received'
          ? 'signed'
          : 'issued'
    return NextResponse.json({ verified: true, recordType: 'offer', status })
  }

  const { data: application, error: applicationError } = await admin.from('assessment_submissions')
    .select('id,full_name,email,offer_status,offer_response_status')
    .eq('reference_number', reference)
    .maybeSingle()
  if (applicationError) return NextResponse.json({ error: 'Unable to verify this reference right now.' }, { status: 500 })
  if (!application || !matchesIdentity(application, parsed.data.candidateEmail, parsed.data.candidateName)) return notVerified()

  const email = application.email?.trim()
  const emailPattern = email?.replace(/[\\%_]/g, '\\$&')
  let documentsStatus = 'not_requested'
  let interviews: { role: string | null; status: string; decisionStatus: string | null }[] = []
  if (emailPattern) {
    const [{ data: portal, error: portalError }, { data: interviewRows, error: interviewsError }] = await Promise.all([
      admin.from('applicant_document_portals')
        .select('status')
        .ilike('applicant_email', emailPattern)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin.from('interview_sessions')
        .select('role,status,started_at,completed_at,decision_status')
        .ilike('candidate_email', emailPattern)
        .order('created_at', { ascending: false })
        .limit(10),
    ])
    if (portalError || interviewsError) return NextResponse.json({ error: 'Unable to verify application progress right now.' }, { status: 500 })
    documentsStatus = portal?.status ?? 'not_requested'
    interviews = (interviewRows ?? []).map(row => ({
      role: row.role,
      status: row.completed_at || row.status === 'completed' ? 'completed' : row.started_at ? 'in_progress' : row.status === 'invited' ? 'invited' : row.status,
      decisionStatus: row.decision_status === 'passed'
        ? 'passed'
        : row.decision_status === 'failed' || row.decision_status === 'not_passed'
          ? 'not_passed'
          : row.completed_at || row.status === 'completed' ? 'pending_review' : null,
    }))
  }

  const { data: assessmentInvite, error: assessmentError } = await admin.from('assessment_invites')
    .select('status,deadline_at')
    .eq('submission_id', application.id)
    .order('invited_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (assessmentError) return NextResponse.json({ error: 'Unable to verify application progress right now.' }, { status: 500 })

  let offerStatus = 'not_issued'
  if (application.offer_status === 'failed') offerStatus = 'issue_failed'
  else if (application.offer_status === 'generating') offerStatus = 'being_prepared'
  else if (application.offer_status === 'sent') {
    offerStatus = application.offer_response_status === 'withdrawn'
      ? 'withdrawn'
      : application.offer_response_status === 'declined'
        ? 'declined'
        : application.offer_response_status === 'signed_received'
          ? 'signed'
          : 'issued'
  }

  return NextResponse.json({
    verified: true,
    recordType: 'application',
    status: 'received',
    documentsStatus,
    interviews,
    skillsAssessment: assessmentInvite
      ? { status: assessmentInvite.status, deadline: assessmentInvite.deadline_at }
      : { status: 'not_invited', deadline: null },
    offerStatus,
  })
}

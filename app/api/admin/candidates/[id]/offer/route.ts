import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) {
    return NextResponse.json({ error: 'Your admin session is not authorized to delete offers.' }, { status: 401 })
  }

  const { id } = await params
  const admin = createAdminClient()
  const deleteBefore = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data: candidate, error: candidateError } = await admin
    .from('assessment_submissions')
    .select('id,offer_sent_at')
    .eq('id', id)
    .eq('offer_status', 'sent')
    .maybeSingle()
  if (candidateError) return NextResponse.json({ error: 'Could not verify the offer.' }, { status: 500 })
  if (!candidate) return NextResponse.json({ error: 'Sent offer not found.' }, { status: 404 })
  if (!candidate.offer_sent_at || new Date(candidate.offer_sent_at).getTime() >= Date.parse(deleteBefore)) {
    return NextResponse.json({ error: 'Offers can only be deleted once they are older than seven days.' }, { status: 409 })
  }

  const { error: checklistError } = await admin
    .from('offer_document_submissions')
    .delete()
    .eq('submission_id', id)
  if (checklistError) return NextResponse.json({ error: 'Could not remove the offer document checklist.' }, { status: 500 })

  const { data: updated, error: updateError } = await admin
    .from('assessment_submissions')
    .update({
      offer_status: null,
      offer_response_status: 'awaiting_response',
      offer_hr_reference: null,
      offer_job_title: null,
      offer_basic_salary: null,
      offer_sent_at: null,
      offer_document_deadline: null,
      offer_acceptance_deadline: null,
      offer_error: null,
      offer_request_key: null,
      offer_start_date: null,
      offer_duty_station: null,
      offer_department: null,
      offer_contract_type: null,
      offer_applicant_name: null,
      offer_contract_duration: null,
      offer_work_arrangement: null,
    })
    .eq('id', id)
    .eq('offer_status', 'sent')
    .lt('offer_sent_at', deleteBefore)
    .select('id')
    .maybeSingle()
  if (updateError) return NextResponse.json({ error: 'Could not remove the offer details. Retry the deletion.' }, { status: 500 })
  if (!updated) return NextResponse.json({ error: 'The offer has already changed. Refresh the page before trying again.' }, { status: 409 })

  return NextResponse.json({ ok: true })
}

import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { createClient } from '@/lib/supabase/server'
import { buildEmploymentContractPdf } from '@/lib/contract-pdf'
import { contractSchema } from '@/lib/contract-schema'
import { HR_CONTACT, formatLongDate, formatMonthlySalary } from '@/lib/offer-letter-pdf'
import { CARE_CONTACT_NUMBER } from '@/lib/email-contact'

const resend = new Resend(process.env.RESEND_API_KEY)
const candidateIdFragment = (id: string) => id.replaceAll('-', '').slice(0, 8).toUpperCase()

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) return NextResponse.json({ error: 'Your admin session is not authorized to issue contracts.' }, { status: 401 })
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: 'Email delivery is not configured. Add RESEND_API_KEY in the project environment.' }, { status: 503 })

  const parsed = contractSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Complete all contract fields, including a basic salary greater than zero.' }, { status: 400 })
  const input = parsed.data
  const contractReference = `CARE-CTR-${new Date().getUTCFullYear()}-${candidateIdFragment(input.submissionId)}`

  const { data: candidate, error: candidateError } = await supabase
    .from('assessment_submissions')
    .select('id,full_name,email,offer_status,offer_response_status,offer_hr_reference,contract_status,contract_request_key')
    .eq('id', input.submissionId)
    .maybeSingle()
  if (candidateError) return NextResponse.json({ error: `Contract storage is not ready: ${candidateError.message}. Apply supabase/migrations/20261228130000_add_contract_issuance.sql, then retry.` }, { status: 503 })
  if (!candidate) return NextResponse.json({ error: 'Candidate not found.' }, { status: 404 })
  if (candidate.offer_status !== 'sent') return NextResponse.json({ error: 'Issue the conditional offer before issuing a contract.' }, { status: 400 })
  if (candidate.offer_response_status !== 'signed_received' && !input.conditionsVerified) {
    return NextResponse.json({ error: 'Record the signed offer as received, or tick the confirmation that all pre-employment conditions have been verified, before issuing the contract.' }, { status: 400 })
  }

  const requestKey = [candidate.id, contractReference, input.startDate, input.endDate, input.basicSalary, input.jobTitle, input.signingDeadline].join(':')
  if (candidate.contract_status === 'sent' && candidate.contract_request_key === requestKey) return NextResponse.json({ message: 'Contract already sent.' })

  const issueDate = new Date()
  const { error: saving } = await supabase.from('assessment_submissions').update({
    contract_status: 'generating',
    contract_error: null,
    contract_request_key: requestKey,
    contract_reference: contractReference,
    contract_employee_name: input.employeeName,
    contract_job_title: input.jobTitle,
    contract_department: input.department,
    contract_line_manager: input.lineManager,
    contract_work_arrangement: input.workArrangement,
    contract_duty_station: input.dutyStation,
    contract_type: input.contractType,
    contract_start_date: input.startDate,
    contract_end_date: input.endDate,
    contract_probation_period: input.probationPeriod,
    contract_basic_salary: input.basicSalary,
    contract_allowances: input.allowances,
    contract_working_hours: input.workingHours,
    contract_annual_leave: input.annualLeave,
    contract_notice_period: input.noticePeriod,
    contract_governing_law: input.governingLaw,
    contract_signing_deadline: input.signingDeadline,
    contract_issued_by: user.email,
  }).eq('id', candidate.id)
  if (saving) return NextResponse.json({ error: `Contract could not be saved: ${saving.message}. Apply supabase/migrations/20261228130000_add_contract_issuance.sql, then retry.` }, { status: 503 })

  let bytes: Uint8Array
  try {
    bytes = await buildEmploymentContractPdf({ ...input, contractReference, offerReference: candidate.offer_hr_reference, issueDate })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Contract PDF could not be generated.'
    await supabase.from('assessment_submissions').update({ contract_status: 'failed', contract_error: message }).eq('id', candidate.id)
    return NextResponse.json({ error: message }, { status: 500 })
  }

  const safeName = candidate.full_name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  const salary = formatMonthlySalary(input.basicSalary)
  const signingDeadline = formatLongDate(input.signingDeadline)
  const text = `Dear ${input.employeeName},

EMPLOYMENT CONTRACT
Reference: ${contractReference}
Position: ${input.jobTitle}
Department: ${input.department}
Contract: ${input.contractType}, ${formatLongDate(input.startDate)} to ${formatLongDate(input.endDate)}
Basic salary: ${salary}
Duty station: ${input.dutyStation}

Following your conditional offer of employment${candidate.offer_hr_reference ? ` (${candidate.offer_hr_reference})` : ''}, CARE International is pleased to issue your employment contract. The attached PDF is in block format: a summary table followed by numbered clauses covering your appointment, term, place of work, remuneration, hours and leave, conduct, notice and general provisions.

HOW TO SIGN AND RETURN
1. Download and print the attached contract.
2. Read every clause carefully.
3. Sign the Employee Signature page using ink.
4. Scan the complete signed document clearly, with all pages in order.
5. Obtain your Human Rights certificate from info@meridianlanguagegroup.org or http://meridianlanguagegroup.org/.
6. Reply to this email with the scanned signed contract and the Human Rights certificate attached by ${signingDeadline}.

QUESTIONS
For questions, reply to this email and quote contract reference ${contractReference}.

Kind regards,

${HR_CONTACT}
Contact number: ${CARE_CONTACT_NUMBER}`

  const sent = await resend.emails.send({
    from: 'CARE International <hr@care-intrnational.org>',
    to: [candidate.email],
    subject: `Employment Contract | ${contractReference}`,
    text,
    attachments: [{ filename: `employment-contract-${safeName}.pdf`, content: Buffer.from(bytes).toString('base64') }],
  })
  if (sent.error) {
    await supabase.from('assessment_submissions').update({ contract_status: 'failed', contract_error: sent.error.message }).eq('id', candidate.id)
    return NextResponse.json({ error: sent.error.message }, { status: 502 })
  }
  const { error: finalError } = await supabase.from('assessment_submissions').update({ contract_status: 'sent', contract_sent_at: issueDate.toISOString(), contract_error: null }).eq('id', candidate.id)
  if (finalError) return NextResponse.json({ error: `Contract sent but status could not be saved: ${finalError.message}` }, { status: 500 })
  return NextResponse.json({ message: 'Contract issued and sent. You can download a copy from the Offers & contracts page.' })
}

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildEmploymentContractPdf } from '@/lib/contract-pdf'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })

  const { data: candidate, error } = await supabase.from('assessment_submissions').select('*').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!candidate || !candidate.contract_reference) return NextResponse.json({ error: 'No contract has been issued to this candidate.' }, { status: 404 })

  const bytes = await buildEmploymentContractPdf({
    employeeName: candidate.contract_employee_name || candidate.full_name,
    jobTitle: candidate.contract_job_title || candidate.offer_job_title || 'Position',
    department: candidate.contract_department || candidate.offer_department || 'Operations',
    lineManager: candidate.contract_line_manager || 'Line manager',
    workArrangement: candidate.contract_work_arrangement || candidate.offer_work_arrangement || 'Remote',
    dutyStation: candidate.contract_duty_station || 'Kigali, Rwanda (working remotely)',
    contractType: candidate.contract_type || candidate.offer_contract_type || 'Fixed-Term',
    startDate: candidate.contract_start_date || candidate.offer_start_date,
    endDate: candidate.contract_end_date,
    probationPeriod: candidate.contract_probation_period || 'As confirmed by Human Resources',
    basicSalary: Number(candidate.contract_basic_salary ?? candidate.offer_basic_salary ?? 0),
    allowances: candidate.contract_allowances || 'As confirmed by Human Resources.',
    workingHours: candidate.contract_working_hours || 'As confirmed by Human Resources.',
    annualLeave: candidate.contract_annual_leave || 'As confirmed by Human Resources.',
    noticePeriod: candidate.contract_notice_period || 'As confirmed by Human Resources.',
    governingLaw: candidate.contract_governing_law || 'the law confirmed by Human Resources',
    signingDeadline: candidate.contract_signing_deadline,
    contractReference: candidate.contract_reference,
    offerReference: candidate.offer_hr_reference ?? null,
    issueDate: new Date(candidate.contract_sent_at ?? Date.now()),
  })
  const safeName = candidate.full_name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="employment-contract-${safeName}.pdf"`, 'Cache-Control': 'no-store' } })
}

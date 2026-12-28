import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildEmploymentContractPdf } from '@/lib/contract-pdf'
import { contractSchema } from '@/lib/contract-schema'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
  const parsed = contractSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Complete all contract fields, including a basic salary greater than zero.' }, { status: 400 })
  const input = parsed.data
  const contractReference = `CARE-CTR-${new Date().getUTCFullYear()}-${input.submissionId.replaceAll('-', '').slice(0, 8).toUpperCase()}`
  const { data: candidate } = await supabase.from('assessment_submissions').select('offer_hr_reference').eq('id', input.submissionId).maybeSingle()
  const bytes = await buildEmploymentContractPdf({ ...input, contractReference, offerReference: candidate?.offer_hr_reference ?? null, issueDate: new Date() })
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="contract-draft-${contractReference}.pdf"`, 'Cache-Control': 'no-store' } })
}

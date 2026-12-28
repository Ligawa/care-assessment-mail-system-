import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildReimbursementPdf } from '@/lib/reimbursement-pdf'
import { reimbursementSchema } from '@/lib/reimbursement-schema'
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) return NextResponse.json({ error: 'Your admin session is not authorized to generate reimbursement forms.' }, { status: 401 })
  const parsed = reimbursementSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Complete the reimbursement form fields.' }, { status: 400 })
  const input = parsed.data
  const reference = `CARE-RMB-${new Date().getUTCFullYear()}-${input.submissionId.replaceAll('-','').slice(0,8).toUpperCase()}`
  const bytes = await buildReimbursementPdf({ ...input, reference, issueDate: new Date() })
  const safeName = input.claimantName.replace(/[^a-z0-9]+/gi,'-').toLowerCase()
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type':'application/pdf', 'Content-Disposition':`attachment; filename="reimbursement-form-${safeName}.pdf"`, 'Cache-Control':'no-store' } })
}

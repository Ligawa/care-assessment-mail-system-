import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildReimbursementPdf } from '@/lib/reimbursement-pdf'
import { reimbursementSchema } from '@/lib/reimbursement-schema'
import { randomBytes } from 'node:crypto'
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email?.toLowerCase().endsWith('@care-intrenational.org')) return NextResponse.json({ error: 'Your admin session is not authorized to generate reimbursement forms.' }, { status: 401 })
  const parsed = reimbursementSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Complete the reimbursement form fields.' }, { status: 400 })
  const input = parsed.data
  // Unique reference for every generated form: date + candidate + random suffix.
  const now = new Date()
  const datePart = now.toISOString().slice(0, 10).replaceAll('-', '')
  const candidatePart = input.submissionId.replaceAll('-', '').slice(0, 6).toUpperCase()
  const randomPart = randomBytes(4).toString('hex').slice(0, 6).toUpperCase()
  const reference = `CARE-RMB-${datePart}-${candidatePart}-${randomPart}`
  const bytes = await buildReimbursementPdf({ ...input, reference, issueDate: now })
  const safeName = input.claimantName.replace(/[^a-z0-9]+/gi,'-').toLowerCase()
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type':'application/pdf', 'Content-Disposition':`attachment; filename="reimbursement-form-${safeName}-${reference}.pdf"`, 'Cache-Control':'no-store' } })
}

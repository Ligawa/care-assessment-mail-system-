import { z } from 'zod'
const amount = z.number().min(0).optional()
export const reimbursementSchema = z.object({
  submissionId: z.string().min(1),
  claimantName: z.string().trim().min(1),
  jobTitle: z.string().trim().default(''),
  ssafeUsd: amount, ifakUsd: amount, logisticsUsd: amount,
  translationUsd: amount, humanRightsUsd: amount,
  notes: z.string().trim().default(''),
})
export type ReimbursementInput = z.infer<typeof reimbursementSchema>

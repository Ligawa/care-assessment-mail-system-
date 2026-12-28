import { z } from 'zod'

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date.')

export const contractSchema = z.object({
  submissionId: z.string().uuid(),
  employeeName: z.string().trim().min(1),
  jobTitle: z.string().trim().min(1).refine(value => value !== 'Assessed position', 'Select the actual position.'),
  department: z.string().trim().min(1),
  lineManager: z.string().trim().min(1),
  workArrangement: z.string().trim().min(1),
  dutyStation: z.string().trim().min(1),
  contractType: z.string().trim().min(1),
  startDate: dateString,
  endDate: dateString,
  probationPeriod: z.string().trim().min(1),
  basicSalary: z.coerce.number().positive(),
  allowances: z.string().trim().min(1),
  workingHours: z.string().trim().min(1),
  annualLeave: z.string().trim().min(1),
  noticePeriod: z.string().trim().min(1),
  governingLaw: z.string().trim().min(1),
  signingDeadline: dateString,
  /**
   * Admin attestation that the conditional-offer requirements have been
   * verified. Required to issue when the signed offer is not yet recorded.
   */
  conditionsVerified: z.boolean().default(false),
}).refine(value => value.endDate > value.startDate, {
  message: 'Contract end date must be after the start date.',
  path: ['endDate'],
})

export type ContractInput = z.infer<typeof contractSchema>

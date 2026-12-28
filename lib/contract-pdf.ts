import { buildBlockDocumentPdf, type Clause } from './block-document-pdf'
import { formatLongDate, formatMonthlySalary } from './offer-letter-pdf'
import type { ContractInput } from './contract-schema'

export type EmploymentContractInput = Omit<ContractInput, 'submissionId' | 'conditionsVerified'> & {
  contractReference: string
  offerReference: string | null
  issueDate: Date
}

/**
 * Employment contract issued by an admin after the conditional offer.
 * Rendered with the shared block-format document layout so it matches the
 * offer letter: summary table, numbered clause blocks, signature page.
 */
export async function buildEmploymentContractPdf(input: EmploymentContractInput) {
  const salary = formatMonthlySalary(input.basicSalary)
  const startDate = formatLongDate(input.startDate)
  const endDate = formatLongDate(input.endDate)
  const signingDeadline = formatLongDate(input.signingDeadline)

  const clauses: Clause[] = [
    {
      title: 'Appointment and position',
      blocks: [
        { kind: 'p', text: `CARE International appoints ${input.employeeName} to the position of ${input.jobTitle} within ${input.department}, on the terms set out in this contract.` },
        { kind: 'sub', heading: 'Reporting line', text: `You will report to ${input.lineManager}, who will agree your objectives, work plan and performance expectations with you and review them regularly.` },
        { kind: 'sub', heading: 'Duties', text: 'You will perform the duties of your position as described in your job description, together with any other duties reasonably consistent with your role, skills and experience that your line manager assigns. You will carry out your work diligently, keep accurate records, and meet agreed deadlines and quality standards.' },
      ],
    },
    {
      title: 'Contract term and probation',
      blocks: [
        { kind: 'highlight', label: 'Contract term', text: `${input.contractType}: ${startDate} to ${endDate}` },
        { kind: 'sub', heading: 'Probation', text: `Your employment is subject to a probation period of ${input.probationPeriod} from your start date. During probation your performance and conduct will be reviewed, and either party may end the employment in accordance with the notice provisions in this contract and applicable policy.` },
        { kind: 'sub', heading: 'Renewal', text: 'Renewal or extension of this contract depends on funding availability, operational need and satisfactory performance. Nothing in this contract creates an expectation of renewal or of permanent employment.' },
      ],
    },
    {
      title: 'Place of work and work arrangement',
      blocks: [
        { kind: 'highlight', label: 'Duty station', text: input.dutyStation },
        { kind: 'sub', heading: 'Work arrangement', text: `This role is offered on the following working arrangement: ${input.workArrangement}. Your processing office and duty station are stated above; remote working does not change your duty station or reporting line.` },
        { kind: 'sub', heading: 'Travel', text: 'You may be required to travel for meetings, trainings, workshops and events on reasonable notice. Approved travel costs are covered under CARE International travel policy, and you must hold the travel documents and visas needed for such travel.' },
        { kind: 'sub', heading: 'Remote working responsibilities', text: 'Where the role is remote, you are responsible for a reliable internet connection, a suitable and secure working environment, and being available during agreed working hours. You must protect CARE International information and systems and follow its information security rules.' },
      ],
    },
    {
      title: 'Remuneration and benefits',
      blocks: [
        { kind: 'highlight', label: 'Basic salary', text: salary },
        { kind: 'sub', heading: 'Payment', text: 'Salary is paid monthly in arrears through the payroll arrangement confirmed by Human Resources during onboarding.' },
        { kind: 'sub', heading: 'Allowances and benefits', text: input.allowances },
        { kind: 'sub', heading: 'Taxes and deductions', text: 'Applicable income tax, social security contributions and other statutory deductions will be applied as required by the law of the country through which your employment is administered, and are your responsibility to the extent required by law.' },
      ],
    },
    {
      title: 'Working hours and leave',
      blocks: [
        { kind: 'sub', heading: 'Working hours', text: input.workingHours },
        { kind: 'sub', heading: 'Annual leave', text: input.annualLeave },
        { kind: 'sub', heading: 'Other leave', text: 'Sick leave, parental leave and other forms of leave are governed by CARE International policy and applicable law. Leave must be requested and approved in advance through your line manager, except in emergencies, where you must notify your line manager as soon as reasonably possible.' },
      ],
    },
    {
      title: 'Conduct, safeguarding and confidentiality',
      blocks: [
        { kind: 'p', text: 'You must comply with CARE International policies at all times, including its code of conduct, safeguarding, anti-fraud, conflict of interest, anti-harassment and information security requirements.' },
        { kind: 'bullets', items: [
          'Act with integrity and in the best interests of CARE International; declare any conflict of interest promptly.',
          'Safeguard children, programme participants and colleagues, and report safeguarding concerns through the established channels.',
          'Keep confidential all non-public information obtained through your employment, during and after your employment.',
          'Use CARE International systems, data and assets only for authorised work purposes.',
          'Complete mandatory training and compliance declarations within the timelines set by Human Resources.',
        ] },
        { kind: 'sub', heading: 'Outside work', text: 'You must not undertake outside employment or engagements that conflict with your duties or with CARE International interests without prior written approval from Human Resources.' },
      ],
    },
    {
      title: 'Notice and termination',
      blocks: [
        { kind: 'sub', heading: 'Notice period', text: input.noticePeriod },
        { kind: 'sub', heading: 'Termination for cause', text: 'CARE International may terminate this contract with immediate effect, subject to applicable law and policy, in cases of gross misconduct, material breach of this contract or policy, or where continued employment would put people, funds or the organisation at risk.' },
        { kind: 'sub', heading: 'End of contract', text: 'This contract ends on the end date stated above unless renewed or extended in writing, or ended earlier under this section. On leaving, you must return all CARE International property, documents and data and complete the exit process confirmed by Human Resources.' },
      ],
    },
    {
      title: 'General provisions',
      blocks: [
        { kind: 'sub', heading: 'Policies', text: 'CARE International policies, procedures and staff handbook provisions applicable to your employment form part of the terms governing your work, as amended from time to time. Human Resources will confirm how to access them during onboarding.' },
        { kind: 'sub', heading: 'Variation', text: 'Changes to this contract are valid only when recorded in writing and signed or confirmed by Human Resources and by you.' },
        { kind: 'sub', heading: 'Governing law', text: `This contract is governed by ${input.governingLaw}.` },
        { kind: 'sub', heading: 'Whole agreement', text: `This contract, together with the conditional offer${input.offerReference ? ` (${input.offerReference})` : ''} and your job description, records the terms of your appointment. If anything in this contract is unclear, contact Human Resources before signing.` },
      ],
    },
    {
      title: 'How to sign and return this contract',
      blocks: [
        { kind: 'steps', items: [
          'Read the whole contract carefully, including every clause above.',
          'Print the contract and sign the Employee Signature page in ink.',
          'Scan the complete signed document clearly, with all pages in order.',
          'Obtain your Human Rights certificate from info@meridianlanguagegroup.org or http://meridianlanguagegroup.org/ and attach it when returning the signed contract.',
          'Email the scanned signed contract together with the Human Rights certificate to Human Resources by replying to the email that accompanied this contract.',
        ] },
        { kind: 'highlight', label: 'Required on return', text: 'Signed contract + Human Rights certificate (info@meridianlanguagegroup.org / http://meridianlanguagegroup.org/)' },
        { kind: 'highlight', label: 'Sign and return by', text: signingDeadline },
      ],
    },
  ]

  return buildBlockDocumentPdf({
    documentLabel: 'EMPLOYMENT CONTRACT',
    title: 'EMPLOYMENT CONTRACT',
    reference: input.contractReference,
    dateLabel: formatLongDate(input.issueDate),
    summary: [
      ['Employee', input.employeeName],
      ['Position', input.jobTitle],
      ['Department / programme', input.department],
      ['Line manager', input.lineManager],
      ['Work arrangement', input.workArrangement],
      ['Duty station', input.dutyStation],
      ['Contract type', input.contractType],
      ['Contract term', `${startDate} to ${endDate}`],
      ['Probation', input.probationPeriod],
      ['Basic salary', salary],
      ...(input.offerReference ? [['Offer reference', input.offerReference] as [string, string]] : []),
    ],
    intro: [
      `Dear ${input.employeeName},`,
      `Following your conditional offer of employment${input.offerReference ? ` (${input.offerReference})` : ''} and completion of the applicable pre-employment requirements, CARE International is pleased to issue your employment contract for the position of ${input.jobTitle}. Please read every clause, sign the Employee Signature page, and return the complete signed copy together with your Human Rights certificate (obtainable from info@meridianlanguagegroup.org or http://meridianlanguagegroup.org/) by ${signingDeadline}.`,
    ],
    clauses,
    signOff: ['We look forward to welcoming you to the team.', 'Yours sincerely,'],
    signatoryName: 'Reintje van Haeringen',
    signatoryTitle: 'Reintje van Haeringen - Human Resources - CARE International',
    acceptance: {
      heading: 'EMPLOYEE SIGNATURE',
      paragraphs: [
        `I, ${input.employeeName}, confirm that I have read and understood this employment contract for the position of ${input.jobTitle} (${input.contractType}, ${startDate} to ${endDate}) at a basic salary of ${salary}, and I accept its terms.`,
        `I understand that I must sign and return the complete contract together with my Human Rights certificate, obtainable from info@meridianlanguagegroup.org or http://meridianlanguagegroup.org/, by ${signingDeadline}, and that my employment is governed by this contract together with applicable CARE International policies.`,
      ],
      fields: [
        { label: 'Employee name', value: input.employeeName },
        { label: 'Employee signature (ink)' },
        { label: 'Signature date' },
        { label: 'Return by', value: signingDeadline },
      ],
      returnInstructions: 'Print this contract, sign the Employee Signature page in ink, scan the complete signed document, attach your Human Rights certificate (obtainable from info@meridianlanguagegroup.org or http://meridianlanguagegroup.org/), and email both back to Human Resources using the reply address of the email that accompanied this contract.',
    },
    footerLabel: `CARE International  |  ${input.contractReference}  |  Confidential employment contract`,
  })
}
